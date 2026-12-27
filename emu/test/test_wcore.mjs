#!/usr/bin/env node
// The WebAssembly loop (src/core/wcore.mjs) against step() (src/core/cpu.mjs), no firmware needed: random instructions of
// every form with a handler, from random registers, flags, undefined flags and memory. Where the loop runs the
// instruction, the registers (all of R), the instruction count and the memory are step()'s; where it leaves, nothing has
// changed. Every handler must have run, so none is compared by leaving alone. Then random straight runs of several
// instructions with PSW writes among them, whose write window the loop counts, against the same number of steps.
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { R, S, PC, SP, PSW, UNDEF, HAZ, step } from '../src/core/cpu.mjs';
import { loopAlone, flushDecode } from '../src/core/interp.mjs';
import { H } from '../src/core/wcore.mjs';
import { U8, Fault, codePhys, invalidateRange } from '../src/core/mem.mjs';

const CODE = 0x60100000, DATA = 0x60200000, SPAN = 0x2000;
function rng(seed) { let x = seed | 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; }; }

export function wcoreTests(cases = 60000, runs = 6000) {
  createMachine({ rom: new Uint8Array(0) });
  const rnd = rng(0x1234567), bad = [], ran = {}, left = {}, name = Object.fromEntries(Object.entries(H).map(([k, v]) => [v, k]));
  const co = codePhys(CODE), data = codePhys(DATA);
  const pick = (a) => a[rnd() % a.length];
  // the memory's pages take their first store before the comparison (their fast store entry is made by it)
  const byte = (o, v) => { U8[o] = v; };
  const operand = (b) => { const k = rnd() % 4; for (let i = 0; i < 6; i++) b.push(k === 0 ? rnd() & 0xff : i === 0 ? rnd() & (k === 1 ? 0xfc : 0x7c) : k === 3 && i === 1 ? rnd() & 3 : 0); };
  const insn = () => {
    const op = rnd() % 3 === 0 ? pick([0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf6, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xcd, 0xdd, 0xce, 0xcf, 0xde, 0xdf]) : rnd() & 0xff, b = [op];
    if (op === 0xfe) b.push(pick([0, 1, 2, 0x80, 0x81, 0x82]), ...[0x10, 0x20, 0, 0].slice(0, 4), rnd() & 0xff);
    else if (op === 0xcd || op === 0xdd) b.push(rnd() & 0xff, 0, ...(op === 0xdd ? [0, 0] : []), (rnd() & 31) << 3, rnd() & 0xfc);
    else if (op === 0xce || op === 0xcf || op === 0xde || op === 0xdf) b.push((rnd() & 31) << 3, rnd() & 0xfc);
    else if (op >= 0xf0) { b.push(rnd() & 0xff); operand(b); } else operand(b);
    return b;
  };
  const regs = () => {
    for (let i = 0; i < 24; i++) R[i] = rnd();
    for (let i = 0; i < 4; i++) { if (rnd() % 8) R[4 + i] = DATA + 0x800 + (rnd() % 0x1000 & (rnd() % 4 ? ~3 : ~0)); if (rnd() % 2) R[i] = pick([0, 1, 4, 8, 31, 32, 0x40, -4, 0x7fffffff, -0x80000000, -1]); }
    if (rnd() % 16) R[SP] = DATA + 0x800 + (rnd() % 0x1000 & ~3);
    R[14] = 0; R[15] = 0; R[23] = 0; R[22] = 0; R[21] &= 1;
    R[PC] = CODE; R[PSW] = rnd() & 0x3f0f; R[UNDEF] = rnd() % 3 ? 0 : rnd() & 15; R[HAZ] = 0;
  };
  const put = (list) => { let o = co; for (const b of list) for (const v of b) byte(o++, v); invalidateRange(co, 96); };
  const mem0 = new Uint8Array(SPAN), mem1 = new Uint8Array(SPAN), low0 = new Uint8Array(0x10000), low1 = new Uint8Array(0x10000), low = codePhys(0);
  const save = (d, l) => { d.set(U8.subarray(data, data + SPAN)); l.set(U8.subarray(low, low + 0x10000)); };
  const load = (d, l) => { U8.set(d, data); U8.set(l, low); };
  const equal = (a, b) => Buffer.compare(a, b) === 0;
  // one case: the loop's n instructions, then the same count of steps from the same state
  const compare = (what, n) => {
    const r0 = R.slice();
    save(mem0, low0);
    const { ran: k, handler } = loopAlone(n), r1 = R.slice();
    save(mem1, low1);
    if (k === 0) { if (r0.some((v, j) => v !== r1[j]) || !equal(mem0, mem1) || !equal(low0, low1)) bad.push(`${what}: left with something changed`); return { k, handler }; }
    load(mem0, low0); R.set(r0); S.insns = 0;
    try { for (let j = 0; j < k; j++) step(); } catch (e) { if (!(e instanceof Fault)) throw e; bad.push(`${what}: step() faults ${e.code}, the loop ran it`); return { k, handler }; }
    for (let j = 0; j < 24; j++) if (R[j] !== r1[j]) { bad.push(`${what}: R[${j}] ${(r1[j] >>> 0).toString(16)}, step() ${(R[j] >>> 0).toString(16)}`); break; }
    save(mem0, low0);
    if (!equal(mem0, mem1) || !equal(low0, low1)) bad.push(`${what}: the memory differs`);
    return { k, handler };
  };
  // a first store in both pages (slowSt enables the fast entry)
  for (const a of [DATA, 0]) { regs(); R[4] = a; R[0] = 0; put([[0x60]]); step(); }
  for (let i = 0; i < SPAN; i++) byte(data + i, rnd());
  for (let i = 0; i < cases; i++) {
    const b = insn();
    put([b]); regs();
    const { k, handler } = compare(b.slice(0, 7).map((v) => v.toString(16).padStart(2, '0')).join(''), 1), t = k ? ran : left;
    t[name[handler]] = (t[name[handler]] ?? 0) + 1;
  }
  // runs: PSW writes (F2F3, FAFC, FAFD), flag users and register forms, the count's end inside a window too
  let windows = 0, total = 0;
  for (let i = 0; i < runs; i++) {
    const list = [];
    for (let j = 0; j < 12; j++) list.push(pick([[0xf2, 0xf3], [0xfa, 0xfc, 0xff, 0x3f], [0xfa, 0xfd, 0, 0x08], [0xcb], [0x40], [0x54], [0xa1], [0xc8, 2], [0xc9, 2], [0x28, 3], [0xf2, 0xe4], [0xe1], [0xf9, 0x00, 3], [0x68], [0x74]]));
    put(list); regs(); R[0] = rnd() & 0x3f0f; R[UNDEF] = 0;
    const n = 1 + rnd() % 12, { k, handler } = compare(list.map((b) => b.map((v) => v.toString(16).padStart(2, '0')).join('')).join(' ') + ` (${n})`, n);
    if (k) ran[name[handler]] = (ran[name[handler]] ?? 0) + 1;
    total += k; if (R[HAZ] !== 0) windows++;
  }
  flushDecode();
  const never = Object.keys(H).filter((h) => h !== 'LEAVE' && !ran[h]);
  return { cases, bad, never, ran: Object.keys(ran).length, left: Object.values(left).reduce((a, b) => a + b, 0), runs, total, windows };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = wcoreTests();
  console.log(`wcore: ${r.cases} instructions and ${r.runs} runs (${r.total} instructions, ${r.windows} ended in a write window): ${r.bad.length} differ; ${r.ran} handlers ran, never: ${r.never.join(' ') || 'none'}; ${r.left} left alone`);
  for (const b of r.bad.slice(0, 20)) console.log('  ' + b);
  process.exit(r.bad.length || r.never.length ? 1 : 0);
}
