// The CPU's strictness faults as named assumptions (src/core/cpufaults.mjs, emu/FIDELITY-NOTES.md 3.2), with no
// firmware: one case per assumption, run on a blank machine through step() ('port') and the interpreter's run(1)
// ('cached'), in the strict mode (the fault as before, nothing counted) and the lenient mode (the assumption's value,
// exactly that assumption counted at the case's pc), and test_core's lockstep of the two in the lenient mode. Plus the registry's own rules: the default mode is lenient (since 2026-12-02), the
// option is validated, every assumption is documented in FIDELITY-NOTES. The memory-model artefacts (FIDELITY 3.6): a
// store into CPU 0's page 0x5000 and beyond it, a fetch through the bus window onto a live-view range, and the interrupt
// entry's pushes with SP in the flash view, in both modes. lenientSession (firmware, bin/test.mjs): an E143 session
// from boot through S1, S2, the menu and playback under both modes, every record equal and no assumption hit; control:
// a call that divides by 0 reports A-CPU-DIV0 in its step's record and the summary.
// heldFaultUnits: bin/modelcheck.mjs's rule for a run's hits (checks/lib/heldfaults.mjs) and its controls. pageSession
// (firmware, E147): which code stores into CPU 0's page, and that nothing reads a byte there before a store.
//   node emu/test/test_cpufaults.mjs [--session]
//   OM_EMU_MODEL=E118 node emu/test/test_cpufaults.mjs --movie-rate     movieRateSession
//   OM_EMU_MODEL=E147 node emu/test/test_cpufaults.mjs --page           pageSession
import fs from 'node:fs';
import { createMachine } from '../src/machine.mjs';
import { R, S, PC, PSW, MDR, FAULT, UNDEF, HAZ, SP, step, execInterrupt } from '../src/core/cpu.mjs';
import { run, stepAny } from '../src/core/interp.mjs';
import { Fault } from '../src/core/mem.mjs';
import { lockstep } from './test_core.mjs';
import { CPU_ASSUMPTIONS, cpuFaults, cpuFaultMode, cpuFaultsDoc, cpuFaultsLine, flashRamSites, resetCpuFaultHits, setCpuFaults } from '../src/core/cpufaults.mjs';
import { heldFaults, FLASHRAM_E147 } from '../checks/lib/heldfaults.mjs';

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
// DIV and DIVU against their definition on 64-bit integers: every pair of the edge values and random ones, with MDR the
// dividend's sign extension or 0 (the compiler's pairs, which step() divides as 32-bit numbers) and others, two registers
// and one (dst = src). -> the first few differences; the number of cases in each form is checked by the caller
function divideCases(m) {
  const bad = [], n = { ext: 0, zero: 0, other: 0, over: 0 }, edge = [0, 1, 2, 3, 7, 10, 0x7fff, 0x10000, 0x7ffffffe, 0x7fffffff, -0x80000000, -0x7fffffff, -10, -7, -3, -2, -1];
  let x = 0x2545f491;
  const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x | 0; };
  const one = (signed, same, a, b, mdr) => {
    if (same) b = a;
    const big = signed ? BigInt : (v) => BigInt(v >>> 0), num = (big(mdr) << 32n) | BigInt(a >>> 0), den = big(b);
    const q = den === 0n ? null : num / den, over = q === null || (signed ? q < -(1n << 31n) || q >= 1n << 31n : q >= 1n << 32n);
    const wantD = over ? a : Number(BigInt.asIntN(32, q)), wantM = over ? mdr : Number(BigInt.asIntN(32, num % den));
    const undef = over ? Z | N | C : !signed && q > 0x7fffffffn ? C | V : C, flags = over ? V : (wantD === 0 ? Z : 0) | (wantD < 0 ? N : 0);
    setup(m, { regs: { d0: b, d1: a, mdr, psw: 0 } });
    R[PC] = CODE + (signed ? 0 : 4) + (same ? 2 : 0);
    step();
    n[over ? 'over' : signed && mdr === a >> 31 ? 'ext' : mdr === 0 ? 'zero' : 'other']++;
    if (R[1] !== wantD || R[MDR] !== wantM || (R[PSW] & 15 & ~undef) !== (flags & ~undef) || R[UNDEF] !== undef || R[FAULT] !== 0) bad.push(`${signed ? 'div' : 'divu'}${same ? ' d1,d1' : ''} ${hex(mdr)}:${hex(a)} / ${hex(b)}: ${hex(R[1])} rem ${hex(R[MDR])} psw ${hex(R[PSW])} undef ${hex(R[UNDEF])}, want ${hex(wantD)} rem ${hex(wantM)} psw ${hex(flags)} undef ${hex(undef)}`);
  };
  const each = (a, b) => { for (const signed of [true, false]) for (const same of [false, true]) for (const mdr of [a >> 31, 0, -1, 1, rnd() >> 24]) one(signed, same, a, b, mdr); };
  m.dbgWrite(CODE, Uint8Array.from([0xf2, 0x61, 0xf2, 0x65, 0xf2, 0x71, 0xf2, 0x75]));   // div d0,d1; div d1,d1; divu d0,d1; divu d1,d1
  for (const a of edge) for (const b of edge) each(a, b);
  for (let i = 0; i < 2000; i++) each(rnd(), rnd() >> (rnd() & 31));
  return { bad, n };
}
function want(got, w) { return (got >>> 0) !== (w >>> 0) ? `got ${hex(got)}, want ${hex(w)}` : null; }
// a lenient divide: V = 1 defined, Dn and MDR kept, N Z C undefined with their values kept
function divCheck(s, dn, mdr, flags0) {
  if ((s.d[1] >>> 0) !== (dn >>> 0) || (s.mdr >>> 0) !== (mdr >>> 0)) return `d1 ${hex(s.d[1])} mdr ${hex(s.mdr)}, want ${hex(dn)} ${hex(mdr)} (kept)`;
  if ((s.psw & 15) !== (flags0 | V)) return `flags ${hex(s.psw & 15)}, want ${hex(flags0 | V)} (V = 1, the rest kept)`;
  if ((s.undef & 15) !== (Z | N | C)) return `undef ${hex(s.undef)}, want Z N C`;
  return null;
}

function setup(m, c) {
  if (c.code) m.dbgWrite(CODE, Uint8Array.from(c.code));
  if (c.regs.stack) m.dbgWrite(STACK, Uint8Array.from(c.regs.stack));
  R.fill(0);
  ['d0', 'd1', 'd2', 'd3'].forEach((k, i) => { if (c.regs[k] !== undefined) R[i] = c.regs[k] | 0; });
  R[MDR] = (c.regs.mdr ?? 0) | 0; R[PSW] = c.regs.psw ?? 0; R[UNDEF] = c.regs.undef ?? 0; R[HAZ] = 0;
  R[SP] = STACK; R[PC] = CODE; R[FAULT] = 0;
  S.insns = 0; S.limit = 0; S.irqReq = false; S.irqWait = false; S.kick = false;
}
function go(engine, c) {
  const until = c.end === null ? -1 : CODE + c.end;
  for (let k = 0; k < 8 && R[PC] !== until && R[FAULT] === 0; k++) {
    if (engine === 'port') { try { step(); } catch (e) { if (!(e instanceof Fault)) throw e; } } else run(1);
    if (c.end === null) break;
  }
  return { pc: R[PC] >>> 0, d: [R[0], R[1], R[2], R[3]], mdr: R[MDR], psw: R[PSW], undef: R[UNDEF], sp: R[SP] >>> 0, fault: R[FAULT] };
}

// ---- the memory-model artefacts (A-FLASHRAM, A-LVFETCH; FIDELITY 3.6) ----
const MEM_IDS = ['A-FLASHRAM', 'A-LVFETCH'];
const le = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
const movA0 = (v) => [0xfc, 0xdc, ...le(v)], movD2 = (v) => [0xfc, 0xce, ...le(v)], ST_D2_A0 = 0x68;   // mov imm32,a0 / d2; mov d2,(a0)
const LV_BUS = 0x95f6c000, LV_CPU = 0xbdf6c000;          // a live-view bank's first byte, and the window's address of it at segment 0x12
function runTo(engine, n) {
  for (let k = 0; k < n && R[FAULT] === 0; k++) {
    if (engine === 'port') { try { stepAny(); } catch (e) { if (!(e instanceof Fault)) throw e; } } else run(1);
  }
}
function memoryCases(m, mode, engine, ok) {
  const tag = `${mode} ${engine}`;
  const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
  const word = (a) => { const b = m.dbgRead(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; };
  // a store into CPU 0's page 0x5000: fault 2 (strict), the page's RAM (lenient, A-FLASHRAM)
  for (const [addr, inPage] of [[0x50002000, true], [0x50010000, false]]) {
    resetCpuFaultHits();
    setup(m, { code: [...movA0(addr), ...movD2(0x12345678), ST_D2_A0, 0xcb], regs: {} });
    runTo(engine, 3);
    const hits = cpuFaultsDoc().hits, at = CODE + 12;
    if (mode === 'lenient' && inPage) {
      ok(R[FAULT] === 0 && R[PC] === at + 1, `${tag} A-FLASHRAM store to ${h8(addr)}: fault ${R[FAULT]} pc ${hex(R[PC])}, want none, ${hex(at + 1)}`);
      ok(word(addr) === 0x12345678, `${tag} A-FLASHRAM: ${h8(addr)} reads ${h8(word(addr))}, want 0x12345678`);
      ok(hits['A-FLASHRAM']?.count === 1 && hits['A-FLASHRAM'].first_pc === h8(at), `${tag} A-FLASHRAM hits ${JSON.stringify(hits)}, want 1 at ${h8(at)}`);
      ok(JSON.stringify(flashRamSites()) === JSON.stringify([[at, 1]]), `${tag} A-FLASHRAM's places ${JSON.stringify(flashRamSites())}, want one store at ${h8(at)}`);
    } else {
      ok(R[FAULT] === 2 && R[PC] === at, `${tag} store to ${h8(addr)}: fault ${R[FAULT]} pc ${hex(R[PC])}, want 2 at ${hex(at)}`);
      ok(!Object.keys(hits).length, `${tag} store to ${h8(addr)}: hits ${JSON.stringify(hits)}, want none`);
    }
  }
  // a fetch through the bus window onto a live-view range: Unported (strict), the range's bytes (lenient, A-LVFETCH):
  // a nop, then 0xff (break, fault 5) at the next byte, both fetched from the range, so two instructions counted
  resetCpuFaultHits();
  m.devices.bus.write(LV_BUS, Uint8Array.from([0xcb, 0xff]));
  setup(m, { code: [...movA0(0x98100058), ...movD2(0x12161514), ST_D2_A0, ...movA0(LV_CPU), 0xf0, 0xf4], regs: {} });
  let err = null;
  try { runTo(engine, 8); } catch (e) { err = e; }
  const hits = cpuFaultsDoc().hits;
  if (mode === 'strict') {
    ok(err?.name === 'Unported' && /live-view/.test(err.message), `${tag} live-view fetch: ${err ? err.message : `fault ${R[FAULT]} at ${hex(R[PC])}`}, want Unported`);
  } else {
    ok(err === null && R[FAULT] === 5 && (R[PC] >>> 0) === LV_CPU + 1, `${tag} A-LVFETCH: ${err ? err.message : `fault ${R[FAULT]} at ${hex(R[PC])}`}, want fault 5 at ${hex(LV_CPU + 1)}`);
    ok(hits['A-LVFETCH']?.count === 2 && hits['A-LVFETCH'].first_pc === h8(LV_CPU), `${tag} A-LVFETCH hits ${JSON.stringify(hits)}, want 2 from ${h8(LV_CPU)}`);
  }
  m.devices.bus.write(LV_BUS, Uint8Array.from([0, 0]));
  R[FAULT] = 0;
}
// The interrupt entry's pushes with SP in the flash view (execInterrupt, a level-5 request presented by a stand-in
// controller): strict drops them (the QEMU parity, mn10300-isa-spec 11.2); lenient stores them as step()'s stores, into
// CPU 0's page 0x5000 (A-FLASHRAM, one hit per push), and faults 2 beyond it.
function entryCases(m, mode, ok) {
  const intc0 = S.intc;
  const word = (a) => { const b = m.dbgRead(a, 4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; };
  S.intc = { level: () => 5, held: () => false, accepted() {} };
  try {
    m.dbgWrite(0x8000 + 4 * 5, Uint8Array.from([0x40, 0x00]));
    for (const sp of [0x50001000, 0x50020000]) {
      const tag = `${mode} entry with SP ${hex(sp)}`;
      resetCpuFaultHits();
      setup(m, { code: [0xcb], regs: { psw: 0x0f00 } });
      R[SP] = sp;
      let f = null, took = false;
      try { took = execInterrupt(); } catch (e) { if (!(e instanceof Fault)) throw e; f = e; }
      const hits = cpuFaultsDoc().hits;
      if (mode === 'strict' || sp === 0x50001000) {
        ok(took && f === null && (R[SP] >>> 0) === sp - 8, `${tag}: accepted ${took} fault ${f?.code} sp ${hex(R[SP])}, want accepted, sp ${hex(sp - 8)}`);
        const pushed = word(sp - 4) === CODE;
        if (mode === 'strict') ok(!pushed && !Object.keys(hits).length, `${tag}: the pushed pc ${pushed ? 'stored' : 'dropped'}, hits ${JSON.stringify(hits)}; want dropped, none`);
        else ok(pushed && word(sp - 8) === 0x0f00 && hits['A-FLASHRAM']?.count === 2, `${tag}: frame {${hex(word(sp - 8))}, ${hex(word(sp - 4))}}, hits ${JSON.stringify(hits)}; want {0xf00, ${hex(CODE)}}, A-FLASHRAM 2`);
      } else {
        ok(!took && f?.code === 2 && f.addr === sp - 8 && (R[SP] >>> 0) === sp && !Object.keys(hits).length, `${tag}: accepted ${took} fault ${f?.code} at ${hex(f?.addr ?? 0)} sp ${hex(R[SP])} hits ${JSON.stringify(hits)}; want fault 2 at ${hex(sp - 8)}, SP kept, none`);
      }
    }
  } finally { S.intc = intc0; R[FAULT] = 0; }
}

export function cpuFaultUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, msg) => { checks++; if (!cond) bad.push(msg); };
  // the registry and the option
  createMachine({ rom: new Uint8Array(0) });
  ok(cpuFaults() === 'lenient' && cpuFaultMode(undefined) === 'lenient', `default mode ${cpuFaults()}, want lenient`);
  // report (the firmware's NMI report at a trap, src/lab/nmi.mjs) takes the assumptions as lenient does
  setCpuFaults('report');
  ok(cpuFaults() === 'lenient' && cpuFaultsDoc().mode === 'report', `report: the cases' mode ${cpuFaults()}, the document's ${cpuFaultsDoc().mode}`);
  setCpuFaults('lenient');
  let threw = false;
  try { cpuFaultMode('loose'); } catch { threw = true; }
  ok(threw, 'cpuFaultMode(\'loose\') did not throw');
  ok(new Set(CPU_ASSUMPTIONS.map((a) => a.id)).size === CPU_ASSUMPTIONS.length, 'assumption ids not unique');
  const notes = fs.readFileSync(new URL('../FIDELITY-NOTES.md', import.meta.url), 'utf8');
  for (const a of CPU_ASSUMPTIONS) {
    ok(notes.includes(a.id), `${a.id} not documented in emu/FIDELITY-NOTES.md`);
    ok(CASES.some((c) => c.id === a.id) || MEM_IDS.includes(a.id), `${a.id} has no test case`);
  }
  const div = divideCases(createMachine({ rom: new Uint8Array(0), cpuFaults: 'lenient' }));
  ok(div.bad.length === 0 && Object.values(div.n).every((v) => v > 500), `DIV and DIVU against 64-bit integers (${JSON.stringify(div.n)}): ${div.bad.length} differ: ${div.bad.slice(0, 3).join('; ')}`);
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
  // the memory-model artefacts (FIDELITY 3.6)
  for (const mode of ['strict', 'lenient']) {
    const m = createMachine({ rom: new Uint8Array(0), cpuFaults: mode });
    for (const engine of ['port', 'cached']) memoryCases(m, mode, engine, ok);
    entryCases(m, mode, ok);
  }
  // the two tiers agree in the lenient mode too, on random states (undefined flags and the PSW window among them), and
  // fewer of those states fault than in the strict mode
  const ls = lockstep({ cases: 10000, seed: 5 }), ll = lockstep({ cases: 10000, seed: 5, cpuFaults: 'lenient' });
  ok(!ll.bad.length, `lenient lockstep: ${ll.bad.slice(0, 3).join(' | ')}`);
  ok(ll.faults < ls.faults, `lenient lockstep faults ${ll.faults}, strict ${ls.faults}: want fewer`);
  // the report line
  resetCpuFaultHits();
  ok(cpuFaultsLine() === 'cpu-faults: lenient; no assumption hit', `line ${cpuFaultsLine()}`);
  createMachine({ rom: new Uint8Array(0) });          // leave the realm in the default mode
  return { checks, bad };
}

// modelcheck's rule on made-up hits: a listed assumption at its instruction or its sites passes and is named; the
// controls each fail
export function heldFaultUnits() {
  const bad = [];
  let checks = 0;
  const h8 = (v) => '0x' + (v >>> 0).toString(16).padStart(8, '0');
  const hit = (sites) => ({ count: sites.reduce((n, [, k]) => n + k, 0), first_pc: h8(sites[0][0]), last_pc: h8(sites.at(-1)[0]) });
  const judge = (sites, expect, more = {}, mode = 'lenient') => heldFaults({ doc: { mode, hits: { ...(sites.length ? { 'A-FLASHRAM': hit(sites) } : {}), ...more } }, sites, expect }).problems;
  const want = [[0x60001000, 1], [0x60001006, 4], [0x60001010, 2]], row = [{ id: 'A-FLASHRAM', sites: want, why: 'w' }];
  const div = { id: 'A-CPU-DIV0', at: 0x50002000, pc: '0x60023020', why: 'd' }, at = (pc, count = 3) => ({ 'A-CPU-DIV0': { count, first_pc: pc, last_pc: pc } });
  const pass = (p, what) => { checks++; if (p.length) bad.push(`${what}: ${p.join('; ')}`); };
  const fails = (p, re, what) => { checks++; if (p.length !== 1 || !re.test(p[0])) bad.push(`control: ${what}: ${JSON.stringify(p)}`); };
  pass(judge(want, row), 'the listed stores');
  pass(judge([want[2], want[0], want[1]], row), 'the same stores in another order');
  pass(judge([], []), 'no hit, none listed');
  pass(judge([], [div], at(div.pc)), 'a listed divide');
  pass(judge([], [], { 'A-LVFETCH': { count: 1, first_pc: '0x1', last_pc: '0x1' } }), 'A-LVFETCH is noted');
  fails(judge(want, []), /A-FLASHRAM 7 x .* not in CPU_FAULTS/, 'stores on a body with no row');
  fails(judge([], row), /A-FLASHRAM 0 x, expected 7/, 'no store on the body with the row');
  fails(judge([want[0], [0x60001006, 5], want[2]], row), /8 x, expected 7 .*at 0x60001006 5 x, expected 4/, 'one store more');
  fails(judge([want[0], [0x60001006, 3], [0x60001008, 1], want[2]], row), /at 0x60001006 3 x, expected 4, at 0x60001008 1 x, expected 0/, 'one store from another place, the count, the first and the last the same');
  fails(judge([], [div]), /no A-CPU-DIV0 at 0x60023020/, 'a listed divide not met');
  fails(judge([], [div], at('0x60023024')), /expected at 0x60023020 alone/, 'the divide elsewhere');
  // (E118's record time divides before a picture and after it: another divide between them has neither pc)
  const between = (div0) => heldFaults({ doc: { mode: 'lenient', hits: at(div.pc) }, div0, expect: [div] }).problems;
  pass(between([[0x60023020, 3]]), 'a listed divide by its places');
  fails(between([[0x60023020, 1], [0x60023100, 2]]), /expected at 0x60023020 alone \(d\); at 0x60023100 2 x/, 'another divide between two of the listed one');
  fails(judge([], [{ ...div, pc: null }]), /does not have/, 'an instruction the image has not');
  fails(judge([], [], {}, 'strict'), /mode strict/, 'the strict mode');
  checks++;
  if (new Set(FLASHRAM_E147.map(([pc]) => pc)).size !== FLASHRAM_E147.length || FLASHRAM_E147.reduce((n, [, k]) => n + k, 0) !== 35) bad.push(`FLASHRAM_E147: ${FLASHRAM_E147.length} places, want 35 stores, each place once`);
  return { checks, bad };
}

// A full E143 session under both modes (needs the firmware): the open (boot to the shooting screen), S1 and S2 (a
// picture on the card), the menu and back, playback, the next picture and back. Every record (token, ok, gui, frame,
// lab_ns) equal in the two modes and no assumption hit: lenient changes nothing on a path strict completes. Control: a
// last step calling muldiv (0x5048368a, emu/refs/isafw.mjs) with a divisor of 0: strict fails it with fault 6,
// lenient completes it with A-CPU-DIV0 in that step's record and the summary.
const SESSION = ['wait:1500', 's1', 's2', 'wait:1000', 'expect:card:DCIM/100OMSYS/P*.JPG', 'menu', 'wait:500', 'expect:gui=SS_MENU/ID_ST_MENU',
  'menu', 'wait:500', 'play', 'wait:1000', 'expect:gui=SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', 'right', 'wait:500', 'play', 'wait:500'];
const DIV0 = 'call:0x5048368a:d0=5,d1=7,a0=0';
export async function lenientSession() {
  const bad = [];
  const { openSession } = await import('../host/session.mjs');
  const runs = {};
  for (const mode of ['strict', 'lenient']) {
    const s = await openSession({ model: 'E143', cpuFaults: mode, tokens: [...SESSION, DIV0], say: () => {} });
    const recs = [s.first, ...(s.first.ok ? s.run(SESSION) : [])];
    const ctl = recs.every((r) => r.ok) ? s.step(DIV0) : null;
    const sum = s.close();
    runs[mode] = { recs: recs.map((r) => ({ token: r.token, ok: r.ok, gui: r.gui, frame: r.frame, lab_ns: r.lab_ns, ...(r.cpu_faults ? { cpu_faults: r.cpu_faults } : {}) })), ctl, sum };
  }
  const { strict: st, lenient: le } = runs;
  if (!st.recs.every((r) => r.ok) || !le.recs.every((r) => r.ok)) bad.push(`a step failed: strict ${JSON.stringify(st.recs.filter((r) => !r.ok))} lenient ${JSON.stringify(le.recs.filter((r) => !r.ok))}`);
  if (JSON.stringify(st.recs) !== JSON.stringify(le.recs)) bad.push(`records differ: strict ${JSON.stringify(st.recs)} lenient ${JSON.stringify(le.recs)}`);
  if ('cpu_faults' in st.sum) bad.push('strict: the summary has cpu_faults');
  const hitsBefore = le.recs.filter((r) => r.cpu_faults);
  if (hitsBefore.length) bad.push(`lenient: assumption hits before the control: ${JSON.stringify(hitsBefore)}`);
  // strict stops at the divide lenient completes: the lenient session's own place
  const sh = le.sum.cpu_faults?.hits ?? {}, at = sh['A-CPU-DIV0']?.first_pc;
  if (!st.ctl || st.ctl.ok || !at || !(st.ctl.error ?? '').includes(`: fault 6 at pc ${at}`)) bad.push(`control strict: ${JSON.stringify(st.ctl && { ok: st.ctl.ok, error: st.ctl.error })}, want a failed step with fault 6 at pc ${at}`);
  if (!le.ctl?.ok || JSON.stringify(le.ctl.cpu_faults) !== '{"A-CPU-DIV0":1}') bad.push(`control lenient: ${JSON.stringify(le.ctl && { ok: le.ctl.ok, error: le.ctl.error, cpu_faults: le.ctl.cpu_faults })}, want ok with {A-CPU-DIV0: 1}`);
  if (le.sum.cpu_faults?.mode !== 'lenient' || Object.keys(sh).join() !== 'A-CPU-DIV0' || sh['A-CPU-DIV0'].count !== 1) bad.push(`lenient summary cpu_faults ${JSON.stringify(le.sum.cpu_faults)}, want A-CPU-DIV0 once`);
  return { checks: 8, bad, note: `${le.recs.length} steps each; lenient hits before the control: ${hitsBefore.length}; control ${le.ctl?.cpu_faults ? JSON.stringify(le.ctl.cpu_faults) : 'none'} at ${sh['A-CPU-DIV0']?.first_pc ?? '-'}` };
}

// E118's movie record time (fact card.movie_rate, docs/model-survey.md finding 59; needs the firmware and
// OM_EMU_MODEL=E118, bin/test.mjs runs it in a child): its divu by the movie recorder's frame rate, 0 before a movie
// take, is A-CPU-DIV0's since S-MOVRATE's retirement (2026-12-14, FIDELITY-NOTES 3.2). Lenient: the open, S1 and
// playback complete, A-CPU-DIV0 the one assumption hit, at the fact's divu alone, and S-MOVRATE not among the stand-ins.
// Control: strict fails the first step that reaches it (S1, X) with fault 6 at that divu, so the hit is the firmware's
// divide by 0 there (the lenient check cannot pass on a path that never divides).
const MOVIE_RATE_SESSION = ['wait:1500', 's1', 'wait:500', 'play', 'wait:1000', 'play', 'wait:500'];
export async function movieRateSession() {
  const bad = [];
  const { openSession } = await import('../host/session.mjs');
  const { fact, MODEL } = await import('../src/fw/model.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  if (MODEL !== 'E118') return { checks: 1, bad: [`the model is ${MODEL}, want E118 (OM_EMU_MODEL)`], note: '' };
  const mr = fact('card.movie_rate', null);
  if (!mr) return { checks: 1, bad: ['E118 has no card.movie_rate'], note: '' };
  const pc = hex(runtime(mr.div));
  const runs = {};
  for (const mode of ['strict', 'lenient']) {
    const s = await openSession({ model: 'E118', cpuFaults: mode, tokens: MOVIE_RATE_SESSION, say: () => {} });
    const recs = [s.first, ...(s.first.ok ? s.run(MOVIE_RATE_SESSION) : [])];
    runs[mode] = { recs, sum: s.close() };
  }
  const { strict: st, lenient: le } = runs;
  if (!le.recs.every((r) => r.ok)) bad.push(`lenient: a step failed: ${JSON.stringify(le.recs.filter((r) => !r.ok).map((r) => [r.token, r.error]))}`);
  const h = le.sum.cpu_faults?.hits ?? {};
  if (Object.keys(h).join() !== 'A-CPU-DIV0' || h['A-CPU-DIV0'].first_pc !== pc || h['A-CPU-DIV0'].last_pc !== pc || !(h['A-CPU-DIV0'].count > 0)) bad.push(`lenient: hits ${JSON.stringify(h)}, want A-CPU-DIV0 at ${pc} alone`);
  if ((le.sum.stand_ins ?? []).includes('S-MOVRATE') || (st.sum.stand_ins ?? []).includes('S-MOVRATE')) bad.push('S-MOVRATE among the stand-ins in use');
  const stop = st.recs.find((r) => !r.ok);
  if (!stop || !/fault=6/.test(stop.error ?? '') || !(stop.error ?? '').includes(pc.slice(2))) bad.push(`control strict: ${JSON.stringify(stop ? [stop.token, (stop.error ?? '').slice(0, 300)] : 'no step failed')}, want fault 6 at ${pc}`);
  return { checks: 4, bad, note: `A-CPU-DIV0 ${h['A-CPU-DIV0']?.count ?? 0} x at ${pc} (${hex(mr.div)}); strict stopped at ${stop ? stop.token : '-'}` };
}

// E147's variables in CPU 0's page 0x5000 (FIDELITY-NOTES 3.2; needs the firmware and OM_EMU_MODEL=E147, bin/test.mjs
// runs it in a child): a log watch over the page from the machine's first run on. Its stores are FLASHRAM_E147's, all in
// the start, and no core reads a byte there that nothing stored before (the page starts with the flash view's code on CPU
// 0). The lab's own writes (its memset hook's) are not counted as stores. Controls, at the end, by code poked over a
// function: a load of 0x50003000, which nothing has stored, is found; one store more fails modelcheck's rule.
const PAGE_SESSION = ['wait:1500', 's1', 's2', 'wait:1500', 'play', 'info', 'play', 'menu', 'down', 'menu', 'wait:500'];
// the accesses [{core, dir, addr, size, ...}] that read a byte their core had not stored
export function readsBeforeStore(log) {
  const stored = new Set(), out = [];
  for (const r of log) for (let i = 0, found = false; i < r.size; i++) {
    const k = r.core * 2 ** 32 + r.addr + i;
    if (r.dir === 'w') stored.add(k); else if (!stored.has(k) && !found) { found = true; out.push(r); }
  }
  return out;
}
export async function pageSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, msg) => { checks++; if (!cond) bad.push(msg); };
  const { openSession } = await import('../host/session.mjs');
  const { MODEL, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { callAt } = await import('../src/fw/facts.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
  const { Simulator } = await import('../src/lab/sim.mjs');
  if (MODEL !== 'E147') return { checks: 1, bad: [`the model is ${MODEL}, want E147 (OM_EMU_MODEL)`], note: '' };
  // the watch goes on at the machine's first use, before any of the firmware runs
  const log = [], METHODS = ['run', 'write', 'set_registers'], was = METHODS.map((k) => Simulator.prototype[k]), armed = new WeakSet();
  METHODS.forEach((k, i) => {
    Simulator.prototype[k] = function (...a) {
      if (!armed.has(this)) { armed.add(this); this.m.setWatchpoints([{ id: 1, lo: 0x50000000, hi: 0x50010000, kind: 3, stop: false }], { onLog: (r) => log.push({ core: this.m.cores?.cur ?? 0, ...r }) }); }
      return was[i].apply(this, a);
    };
  });
  let s, first;
  try { s = await openSession({ model: MODEL, goOn: true }); } finally { METHODS.forEach((k, i) => { Simulator.prototype[k] = was[i]; }); }
  first = log.length;
  const recs = [s.first, ...s.run(PAGE_SESSION)], own = log.filter((r) => r.core === 0), early = readsBeforeStore(log);
  const expect = [{ id: 'A-FLASHRAM', sites: FLASHRAM_E147.map(([a, n]) => [runtime(a) >>> 0, n]), why: 'cam.c' }];
  const judge = () => heldFaults({ doc: cpuFaultsDoc(), sites: flashRamSites(), expect }).problems;
  const show = (r) => `core ${r.core} pc ${hex(r.pc)} ${r.dir} ${hex(r.addr)}+${r.size}`;
  ok(recs.every((r) => r.ok), `a step failed: ${JSON.stringify(recs.filter((r) => !r.ok).map((r) => [r.token, r.error]))}`);
  ok(!judge().length, `the stores: ${judge().join('; ')}`);
  const stores = own.filter((r) => r.dir === 'w'), reads = own.filter((r) => r.dir === 'r');
  ok(stores.length === 35 && stores.every((r) => r.addr >= 0x50003078 && r.addr < 0x500030c0), `CPU 0's stores seen by the watch: ${stores.length}, ${stores.filter((r) => r.addr < 0x50003078 || r.addr >= 0x500030c0).map(show)}`);
  ok(log.slice(first).every((r) => r.core !== 0), `CPU 0's accesses after the start: ${log.slice(first).filter((r) => r.core === 0).map(show).slice(0, 5)}`);
  ok(reads.length > 0 && !early.length, `reads before a store: ${early.slice(0, 5).map(show)}; CPU 0's reads ${reads.length}`);
  // the controls
  const lab = s.player.session.lab, img = lab.image;
  let to = null;
  for (let o = 0x8000; to === null; o++) { const c = callAt(img, o); if (c && c.to > 0x8000 && c.to < img.length && ![...Array(9).keys()].some((k) => lab.hooks.has(IMAGE_BASE + c.to + k))) to = c.to; }
  const rt = IMAGE_BASE + to, orig = Buffer.from(img.subarray(to, to + 9)).toString('hex');
  // code, then `ret [],0`
  const poke = (code) => { s.step(`write:${hex(rt)}=${code}df0000`); const r = s.step(`call:${hex(0x50000000 + to)}:frame=0/0,d0=0`); s.step(`write:${hex(rt)}=${orig}`); return r; };
  const load = poke('fca400300050'), now = readsBeforeStore(log).filter((r) => r.core === 0);                 // mov (0x50003000),d0
  ok(load.ok && now.length === 1 && now[0].addr === 0x50003000 && now[0].pc === rt, `control: a load of 0x50003000: ${load.error ?? 'ok'}, ${now.map(show)}`);
  const store = poke('fc8100300050'), p = judge();                                                            // mov d0,(0x50003000)
  ok(store.ok && p.length === 1 && p[0].includes(`at ${hex(rt)} 1 x, expected 0`), `control: a store more: ${store.error ?? 'ok'}, ${p.join('; ')}`);
  s.close();
  return { checks, bad, note: `CPU 0 stores ${stores.length} times into ${hex(Math.min(...stores.map((r) => r.addr)))}..${hex(Math.max(...stores.map((r) => r.addr + r.size - 1)))} and reads ${reads.length} times, ${early.length} before a store on any core` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--session', '--movie-rate', '--page']);
  const r = cpuFaultUnits(), held = heldFaultUnits();
  r.checks += held.checks; r.bad.push(...held.bad);
  console.log(`cpu strictness faults (src/core/cpufaults.mjs): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  let sb = [];
  if (process.argv.includes('--movie-rate')) {
    const t = await movieRateSession();
    console.log(`E118's movie record time under A-CPU-DIV0: ${t.checks - t.bad.length}/${t.checks} (${t.note})`);
    t.bad.forEach((x) => console.log('  ', x));
    sb = t.bad;
  }
  if (process.argv.includes('--page')) {
    const t = await pageSession();
    console.log(`E147's variables in CPU 0's page 0x5000: ${t.checks - t.bad.length}/${t.checks} (${t.note})`);
    t.bad.forEach((x) => console.log('  ', x));
    sb = [...sb, ...t.bad];
  }
  if (process.argv.includes('--session')) {
    const t = await lenientSession();
    console.log(`lenient E143 session: ${t.checks - t.bad.length}/${t.checks} (${t.note})`);
    t.bad.forEach((x) => console.log('  ', x));
    sb = [...sb, ...t.bad];
  }
  process.exit(r.bad.length || sb.length ? 1 : 0);
}
