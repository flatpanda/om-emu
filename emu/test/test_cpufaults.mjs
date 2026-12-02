// The CPU's strictness faults as named assumptions (src/core/cpufaults.mjs, emu/FIDELITY-NOTES.md 3.2), with no
// firmware: one case per assumption, run on a blank machine through step() ('port') and the interpreter's run(1)
// ('cached'), in the strict mode (the fault as before, nothing counted) and the lenient mode (the assumption's value,
// exactly that assumption counted at the case's pc), and test_core's lockstep of the two in the lenient mode. Plus the registry's own rules: the default mode is strict, the
// option is validated, every assumption is documented in FIDELITY-NOTES.
//   node emu/test/test_cpufaults.mjs
import fs from 'node:fs';
import { createMachine } from '../src/machine.mjs';
import { R, S, PC, PSW, MDR, FAULT, UNDEF, HAZ, SP, step } from '../src/core/cpu.mjs';
import { run } from '../src/core/interp.mjs';
import { Fault } from '../src/core/mem.mjs';
import { lockstep } from './test_core.mjs';
import { CPU_ASSUMPTIONS, cpuFaults, cpuFaultMode, cpuFaultsDoc, cpuFaultsLine, resetCpuFaultHits } from '../src/core/cpufaults.mjs';

const CODE = 0x1000, STACK = 0x20100;
const Z = 1, N = 2, C = 4, V = 8;
const hex = (v) => '0x' + (v >>> 0).toString(16);
const f32 = (x) => { const b = new Float32Array([x]); return new Int32Array(b.buffer)[0]; };

// Each case: id (the assumption), code, regs {d0..d3, mdr, psw, undef, stack: [bytes at STACK]}, the pc of the
// instruction that meets the case (offset into code), the strict fault, and check(lenient state) -> a problem or null.
const CASES = [
  { id: 'A-CPU-UNDEF', what: 'asl then bcs reads C left undefined',
    code: [0xf8, 0xc0, 0x03, 0xc4, 0x04, 0xcb, 0xcb, 0xcb, 0xcb], at: 3, fault: 6, regs: { d0: 1, psw: C }, end: 7,
    check: (s) => s.pc !== CODE + 7 ? `pc ${hex(s.pc)}, want the taken branch ${hex(CODE + 7)} (C kept at 1)` : null },
  { id: 'A-CPU-UNDEF', what: 'mul then addc reads C left undefined',
    code: [0xf2, 0x41, 0xf1, 0x46, 0xcb], at: 2, fault: 6, regs: { d0: 3, d1: 5, d2: 10, psw: C }, end: 4,
    check: (s) => s.d[2] !== 26 ? `d2 ${s.d[2]}, want 26 (10 + d1 = 15 + the kept C)` : null },
  { id: 'A-CPU-PSWDELAY', what: 'mov psw,d1 right after mov d0,psw',
    code: [0xf2, 0xf3, 0xf2, 0xe5, 0xcb], at: 2, fault: 6, regs: { d0: 0x0805 }, end: 4,
    check: (s) => s.d[1] !== 0x0805 ? `d1 ${hex(s.d[1])}, want 0x805 (the PSW as written)` : null },
  { id: 'A-CPU-PSWDELAY', what: 'beq right after or imm16,psw',
    code: [0xfa, 0xfd, 0x01, 0x00, 0xc8, 0x04, 0xcb, 0xcb, 0xcb, 0xcb], at: 4, fault: 6, regs: {}, end: 8,
    check: (s) => s.pc !== CODE + 8 ? `pc ${hex(s.pc)}, want the taken beq ${hex(CODE + 8)} (Z as written)` : null },
  { id: 'A-CPU-PSWRSV', what: 'mov d0,psw with bits 4 and 14 set',
    code: [0xf2, 0xf3, 0xcb, 0xcb, 0xcb], at: 0, fault: 6, regs: { d0: 0x4813 }, end: 4,
    check: (s) => s.psw !== 0x0803 ? `psw ${hex(s.psw)}, want 0x803 (reserved bits 0)` : null },
  { id: 'A-CPU-PSWRSV', what: 'or 0x0010,psw',
    code: [0xfa, 0xfd, 0x10, 0x00, 0xcb, 0xcb, 0xcb], at: 0, fault: 6, regs: { psw: 0x0802 }, end: 6,
    check: (s) => s.psw !== 0x0802 ? `psw ${hex(s.psw)}, want 0x802 (bit 4 ignored)` : null },
  { id: 'A-CPU-PSWRSV', what: 'rti popping a PSW with bits 7 and 15 set',
    code: [0xf0, 0xfd], at: 0, fault: 6, regs: { stack: [0x84, 0x80, 0, 0, 0x40, 0x10, 0, 0] }, end: null,
    check: (s) => s.psw !== 0x0004 || s.pc !== 0x1040 || s.sp !== STACK + 8 ? `psw ${hex(s.psw)} pc ${hex(s.pc)} sp ${hex(s.sp)}, want 0x4, 0x1040, ${hex(STACK + 8)}` : null },
  { id: 'A-CPU-DIV0', what: 'div d0,d1 with d0 = 0',
    code: [0xf2, 0x61, 0xcb], at: 0, fault: 6, regs: { d0: 0, d1: 123, mdr: 7, psw: Z }, end: 2,
    check: (s) => divCheck(s, 123, 7, Z) },
  { id: 'A-CPU-DIV0', what: 'divu d0,d1 with d0 = 0',
    code: [0xf2, 0x71, 0xcb], at: 0, fault: 6, regs: { d0: 0, d1: 0x80000000, mdr: 0, psw: N }, end: 2,
    check: (s) => divCheck(s, 0x80000000, 0, N) },
  { id: 'A-CPU-DIVOVF', what: 'div: 2^31 / 1',
    code: [0xf2, 0x61, 0xcb], at: 0, fault: 6, regs: { d0: 1, d1: 0x80000000, mdr: 0 }, end: 2,
    check: (s) => divCheck(s, 0x80000000, 0, 0) },
  { id: 'A-CPU-DIVOVF', what: 'div: INT64_MIN / -1',
    code: [0xf2, 0x61, 0xcb], at: 0, fault: 6, regs: { d0: -1, d1: 0, mdr: 0x80000000 }, end: 2,
    check: (s) => divCheck(s, 0, 0x80000000, 0) },
  { id: 'A-CPU-DIVOVF', what: 'divu: 2^32 / 1',
    code: [0xf2, 0x71, 0xcb], at: 0, fault: 6, regs: { d0: 1, d1: 0, mdr: 1 }, end: 2,
    check: (s) => divCheck(s, 0, 1, 0) },
  { id: 'A-UDF-IEEE', what: 'udf02: Inf + 1',
    code: [0xf6, 0x24, 0xcb], at: 0, fault: 1, regs: { d0: 0x7f800000, d1: f32(1) }, end: 2, check: (s) => want(s.d[0], 0x7f800000) },
  { id: 'A-UDF-IEEE', what: 'udf02: max + max overflows',
    code: [0xf6, 0x24, 0xcb], at: 0, fault: 1, regs: { d0: 0x7f7fffff, d1: 0x7f7fffff }, end: 2, check: (s) => want(s.d[0], 0x7f800000) },
  { id: 'A-UDF-IEEE', what: 'udf03: Inf - Inf is the default NaN',
    code: [0xf6, 0x34, 0xcb], at: 0, fault: 1, regs: { d0: 0x7f800000, d1: 0x7f800000 }, end: 2, check: (s) => want(s.d[0], 0x7fc00000) },
  { id: 'A-UDF-IEEE', what: 'udf04: min normal * 0.5 is subnormal',
    code: [0xf6, 0x44, 0xcb], at: 0, fault: 1, regs: { d0: 0x00800000, d1: f32(0.5) }, end: 2, check: (s) => want(s.d[0], 0x00400000) },
  { id: 'A-UDF-IEEE', what: 'udf05: -1 / 0',
    code: [0xf6, 0x54, 0xcb], at: 0, fault: 1, regs: { d0: f32(-1), d1: 0 }, end: 2, check: (s) => want(s.d[0], 0xff800000) },
  { id: 'A-UDF-IEEE', what: 'udf02: subnormal + subnormal',
    code: [0xf6, 0x24, 0xcb], at: 0, fault: 1, regs: { d0: 1, d1: 2 }, end: 2, check: (s) => want(s.d[0], 3) },
  { id: 'A-UDF-FCMP', what: 'udf06 with a NaN: unordered',
    code: [0xf6, 0x61, 0xcb], at: 0, fault: 1, regs: { d0: 0x7fc00000, d1: f32(1), psw: Z | N | V }, end: 2,
    check: (s) => (s.psw & 15) !== C || (s.undef & 15) ? `flags ${hex(s.psw & 15)} undef ${hex(s.undef)}, want C alone, defined` : null },
  { id: 'A-UDF-FCMP', what: 'udf06: 1 against Inf is less',
    code: [0xf6, 0x61, 0xcb], at: 0, fault: 1, regs: { d0: f32(1), d1: 0x7f800000 }, end: 2,
    check: (s) => (s.psw & 15) !== N ? `flags ${hex(s.psw & 15)}, want N (Dm < Dn)` : null },
  { id: 'A-UDF-F2I', what: 'udf14 128 of NaN',
    code: [0xfb, 0xe0, 0x80, 0x00, 0xcb], at: 0, fault: 1, regs: { d0: 0x7fc00000 }, end: 4, check: (s) => want(s.d[0], 0x7fffffff) },
  { id: 'A-UDF-F2I', what: 'udf14 128 of -Inf',
    code: [0xfb, 0xe0, 0x80, 0x00, 0xcb], at: 0, fault: 1, regs: { d0: 0xff800000 }, end: 4, check: (s) => want(s.d[0], 0x7fffffff) },
  { id: 'A-UDF-F2I', what: 'udf14 128 of -2^32',
    code: [0xfb, 0xe0, 0x80, 0x00, 0xcb], at: 0, fault: 1, regs: { d0: f32(-4294967296) }, end: 4, check: (s) => want(s.d[0], 0x7fffffff) },
];
function want(got, w) { return (got >>> 0) !== (w >>> 0) ? `got ${hex(got)}, want ${hex(w)}` : null; }
// a lenient divide: V = 1 defined, Dn and MDR kept, N Z C undefined with their values kept
function divCheck(s, dn, mdr, flags0) {
  if ((s.d[1] >>> 0) !== (dn >>> 0) || (s.mdr >>> 0) !== (mdr >>> 0)) return `d1 ${hex(s.d[1])} mdr ${hex(s.mdr)}, want ${hex(dn)} ${hex(mdr)} (kept)`;
  if ((s.psw & 15) !== (flags0 | V)) return `flags ${hex(s.psw & 15)}, want ${hex(flags0 | V)} (V = 1, the rest kept)`;
  if ((s.undef & 15) !== (Z | N | C)) return `undef ${hex(s.undef)}, want Z N C`;
  return null;
}

function setup(m, c) {
  m.dbgWrite(CODE, Uint8Array.from(c.code));
  if (c.regs.stack) m.dbgWrite(STACK, Uint8Array.from(c.regs.stack));
  R.fill(0);
  ['d0', 'd1', 'd2', 'd3'].forEach((k, i) => { if (c.regs[k] !== undefined) R[i] = c.regs[k] | 0; });
  R[MDR] = (c.regs.mdr ?? 0) | 0; R[PSW] = c.regs.psw ?? 0; R[UNDEF] = c.regs.undef ?? 0; R[HAZ] = 0;
  R[SP] = STACK; R[PC] = CODE; R[FAULT] = 0;
  S.insns = 0; S.limit = 0; S.irqReq = false; S.irqWait = false; S.kick = false; S.exitReq = false;
}
function go(engine, c) {
  const until = c.end === null ? -1 : CODE + c.end;
  for (let k = 0; k < 8 && R[PC] !== until && R[FAULT] === 0; k++) {
    if (engine === 'port') { try { step(); } catch (e) { if (!(e instanceof Fault)) throw e; } } else run(1);
    if (c.end === null) break;
  }
  return { pc: R[PC] >>> 0, d: [R[0], R[1], R[2], R[3]], mdr: R[MDR], psw: R[PSW], undef: R[UNDEF], sp: R[SP] >>> 0, fault: R[FAULT] };
}

export function cpuFaultUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, msg) => { checks++; if (!cond) bad.push(msg); };
  // the registry and the option
  createMachine({ rom: new Uint8Array(0) });
  ok(cpuFaults() === 'strict', `default mode ${cpuFaults()}, want strict`);
  let threw = false;
  try { cpuFaultMode('loose'); } catch { threw = true; }
  ok(threw, 'cpuFaultMode(\'loose\') did not throw');
  ok(new Set(CPU_ASSUMPTIONS.map((a) => a.id)).size === CPU_ASSUMPTIONS.length, 'assumption ids not unique');
  const notes = fs.readFileSync(new URL('../FIDELITY-NOTES.md', import.meta.url), 'utf8');
  for (const a of CPU_ASSUMPTIONS) {
    ok(notes.includes(a.id), `${a.id} not documented in emu/FIDELITY-NOTES.md`);
    ok(CASES.some((c) => c.id === a.id), `${a.id} has no test case`);
  }
  // the cases
  for (const mode of ['strict', 'lenient']) {
    const m = createMachine({ rom: new Uint8Array(0), cpuFaults: mode });
    ok(m.cpuFaults === mode && cpuFaults() === mode, `createMachine cpuFaults ${mode}: machine ${m.cpuFaults}, realm ${cpuFaults()}`);
    for (const engine of ['port', 'cached']) {
      for (const c of CASES) {
        const tag = `${mode} ${engine} ${c.id} (${c.what})`;
        resetCpuFaultHits();
        setup(m, c);
        const s = go(engine, c);
        const hits = cpuFaultsDoc().hits;
        checks++;
        if (mode === 'strict') {
          if (s.fault !== c.fault || s.pc !== CODE + c.at) bad.push(`${tag}: fault ${s.fault} at ${hex(s.pc)}, want ${c.fault} at ${hex(CODE + c.at)}`);
          else if (Object.keys(hits).length) bad.push(`${tag}: counted ${Object.keys(hits).join(', ')} in strict mode`);
          continue;
        }
        const ids = Object.keys(hits);
        if (s.fault !== 0) { bad.push(`${tag}: fault ${s.fault} at ${hex(s.pc)}`); continue; }
        if (ids.length !== 1 || ids[0] !== c.id || hits[c.id].first_pc !== '0x' + (CODE + c.at).toString(16).padStart(8, '0')) {
          bad.push(`${tag}: hits ${JSON.stringify(hits)}, want ${c.id} at ${hex(CODE + c.at)}`); continue;
        }
        const p = c.check(s);
        if (p) bad.push(`${tag}: ${p}`);
      }
    }
  }
  // the two tiers agree in the lenient mode too, on random states (undefined flags and the PSW window among them), and
  // fewer of those states fault than in the strict mode
  const ls = lockstep({ cases: 10000, seed: 5 }), ll = lockstep({ cases: 10000, seed: 5, cpuFaults: 'lenient' });
  ok(!ll.bad.length, `lenient lockstep: ${ll.bad.slice(0, 3).join(' | ')}`);
  ok(ll.faults < ls.faults, `lenient lockstep faults ${ll.faults}, strict ${ls.faults}: want fewer`);
  // the report line
  resetCpuFaultHits();
  ok(cpuFaultsLine() === 'cpu-faults: lenient; no assumption hit', `line ${cpuFaultsLine()}`);
  createMachine({ rom: new Uint8Array(0) });          // leave the realm strict
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = cpuFaultUnits();
  console.log(`cpu strictness faults (src/core/cpufaults.mjs): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
