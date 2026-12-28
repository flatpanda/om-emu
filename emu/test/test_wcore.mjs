#!/usr/bin/env node
// The WebAssembly loop (src/core/wcore.mjs) against step() (src/core/cpu.mjs), no firmware needed: random instructions of
// every form with a handler, from random registers, flags, undefined flags and memory. Where the loop runs the
// instruction, the registers (all of R), the instruction count and the memory are step()'s; where it leaves, nothing has
// changed. Every handler must have run, so none is compared by leaving alone. Then random straight runs of several
// instructions with PSW writes among them, whose write window the loop counts, against the same number of steps.
// The on-chip SRAM, smaller than a page, is among the operands, and by itself: each width at its ends, and not at all
// where a watchpoint, a strict range or the data-cache model has to see the access. So are the hardware semaphores, whose
// bit operations the loop does while no device access of the slice has committed the time (LOCK[0]).
// Last the slots' table by itself: more instructions than it has slots, code written between two runs (by a store of the
// code before it, by the lab, with the bytes that are there already), and a core's own page, whose slots go at each switch.
import { fileURLToPath } from 'node:url';
import { createMachine } from '../src/machine.mjs';
import { R, S, PC, SP, PSW, UNDEF, HAZ, step } from '../src/core/cpu.mjs';
import { loopAlone, flushDecode, run, loopLists, setLocalPage, coreInterp, setCoreInterp } from '../src/core/interp.mjs';
import { H } from '../src/core/wcore.mjs';
import { U8, Fault, codePhys, invalidateRange, findRegion, setWatchpoints, setStrict, setMmioTrace, runningCore, LOCK, LOCKS } from '../src/core/mem.mjs';
import { BOARD } from '../src/fw/board.mjs';

const CODE = 0x60100000, DATA = 0x60200000, SPAN = 0x2000;
function rng(seed) { let x = seed | 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x >>> 0; }; }

export function wcoreTests(cases = 60000, runs = 6000) {
  const m = createMachine({ rom: new Uint8Array(0) });
  const rnd = rng(0x1234567), bad = [], ran = {}, left = {}, name = Object.fromEntries(Object.entries(H).map(([k, v]) => [v, k]));
  const co = codePhys(CODE), data = codePhys(DATA), SRAM = BOARD.sram, SSIZE = BOARD.sram_size, sram = codePhys(SRAM);
  const { base: ISC, stride: STRIDE, groups: GROUPS } = BOARD.isc, NL = LOCKS.length;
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
    if (rnd() % 8 === 0) R[4 + rnd() % 4] = SRAM - 0x40 + (rnd() % (SSIZE + 0x80) & ~3);
    if (rnd() % 16 === 0) R[4 + rnd() % 4] = ISC + STRIDE * (rnd() % (GROUPS + 1)) + (rnd() % 8 ? 0 : 1);
    if (rnd() % 16 === 0) R[SP] = SRAM - 0x40 + (rnd() % (SSIZE + 0x80) & ~3);
    R[14] = 0; R[15] = 0; R[23] = 0; R[22] = 0; R[21] &= 1;
    R[PC] = CODE; R[PSW] = rnd() & 0x3f0f; R[UNDEF] = rnd() % 3 ? 0 : rnd() & 15; R[HAZ] = 0;
  };
  const put = (list) => { let o = co; for (const b of list) for (const v of b) byte(o++, v); invalidateRange(co, 96); };
  const mem0 = new Uint8Array(SPAN + SSIZE + NL), mem1 = new Uint8Array(SPAN + SSIZE + NL), low0 = new Uint8Array(0x10000), low1 = new Uint8Array(0x10000), low = codePhys(0);
  const save = (d, l) => { d.set(U8.subarray(data, data + SPAN)); d.set(U8.subarray(sram, sram + SSIZE), SPAN); d.set(LOCKS, SPAN + SSIZE); l.set(U8.subarray(low, low + 0x10000)); };
  const load = (d, l) => { U8.set(d.subarray(0, SPAN), data); U8.set(d.subarray(SPAN, SPAN + SSIZE), sram); LOCKS.set(d.subarray(SPAN + SSIZE)); U8.set(l, low); };
  const equal = (a, b) => Buffer.compare(a, b) === 0;
  // one case: the loop's n instructions, then the same count of steps from the same state
  const compare = (what, n, commit = false) => {
    const r0 = R.slice();
    LOCK[0] = commit ? 0 : 1;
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
  for (let i = 0; i < SSIZE; i++) byte(sram + i, rnd());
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
  // the SRAM by itself: [the form, its width, a store] at each of its ends, where the loop runs it or leaves
  const forms = [[[0x70], 4, false], [[0x60], 4, true], [[0xf0, 0x60], 2, false], [[0xf0, 0x70], 2, true], [[0xf0, 0x40], 1, false], [[0xf0, 0x50], 1, true]];
  let part = 0;
  const at = (what, runs) => {
    for (const [b, w, store] of forms) for (const a of [SRAM - w, SRAM, SRAM + SSIZE - w, SRAM + SSIZE]) {
      put([b]); regs(); R[4] = a; R[0] = rnd();
      const inside = a >= SRAM && a < SRAM + SSIZE, { k } = compare(`${what}: ${b.map((v) => v.toString(16)).join('')} at ${a.toString(16)}`, 1);
      part++;
      if (k !== (inside && runs(store) ? 1 : 0)) bad.push(`${what}: width ${w} ${store ? 'store' : 'load'} at ${a.toString(16)}: the loop ran ${k}`);
    }
  };
  if (findRegion(SRAM - 4) !== null || findRegion(SRAM + SSIZE) !== null) bad.push('the SRAM has a neighbour: its ends are not the test\'s');
  at('the SRAM', () => true);
  setWatchpoints([{ id: 1, lo: SRAM + 0x100, hi: SRAM + 0x104, kind: 3, stop: false }]); at('the SRAM watched', () => false);
  setWatchpoints([]); at('and no more', () => true);
  setStrict({ stores: [[SRAM, SRAM + 4]], reads: [], report() {} }); at('a strict store range on it', (store) => !store);
  setStrict({ stores: [], reads: [[SRAM, SRAM + 4]], report() {} }); at('a strict read range on it', (store) => store);
  setStrict({ stores: [], reads: [], report() {}, cache: { model: { attach() {}, ld() {}, st() {}, wrote() {} }, lo: DATA, hi: DATA + 0x10000 } }); at('the data-cache model', () => false);
  setStrict(null); at('strict off', () => true);
  // the semaphores: bset, bclr (dn,(am)) and btst imm8,(d8,am) at each register, beside them and past the last
  let locks = 0;
  const lock = (what, on, commit = false) => {
    for (const b of [[0xf0, 0x80], [0xf0, 0x90], [0xfa, 0xf8, 0, 1]]) for (let k = 0; k <= GROUPS; k++) for (const off of [0, 1]) for (const v of [0, 1]) {
      put([b]); regs(); R[4] = ISC + k * STRIDE + off; R[0] = 1;
      LOCKS.fill(0); LOCKS[k] = v;
      const { k: ran } = compare(`${what}: ${b.map((x) => x.toString(16)).join('')} at semaphore ${k} + ${off}, ${v}`, 1, commit);
      locks++;
      if (ran !== (on && k < GROUPS && off === 0 ? 1 : 0)) bad.push(`${what}: ${b.map((x) => x.toString(16)).join('')} at semaphore ${k} + ${off}: the loop ran ${ran}`);
    }
  };
  lock('a semaphore', true); lock('after a device access', false, true);
  setMmioTrace(() => {}); lock('with the MMIO trace', false);
  setMmioTrace(() => {}, true); lock("with a trace of the other cores", true);
  runningCore(1); lock("with a trace of the other cores, on core 1", false); runningCore(0); setMmioTrace(null);
  setWatchpoints([{ id: 1, lo: ISC, hi: ISC + 1, kind: 3, stop: false }]); lock('watched', false); setWatchpoints([]);
  setStrict({ stores: [], reads: [], report() {}, slowLoad() {} }); lock('with the interrupt-hold watch', false); setStrict(null);
  lock('and with none of them', true);
  LOCKS.fill(0);
  const time = m.devices.time;
  if (!time) bad.push('the machine has no time of its own: the semaphores\' commit is not tested');
  else { time.sync(); const after = LOCK[0]; time.budget(10); if (after !== 0 || LOCK[0] !== 1) bad.push(`LOCK[0] is ${after} after a commit and ${LOCK[0]} at a slice's start, want 0 and 1`); }
  // the slots' table: a run of nops with `inc d0` at some places
  flushDecode();
  const MANY = (1 << 18) + 5000, tab = (what, n, d0, pc = CODE) => {
    R.fill(0); R[PC] = pc; R[SP] = DATA + 0x800; S.insns = 0; S.fault = null;
    run(n);
    if (S.insns !== n || R[PC] !== pc + n || R[0] !== d0) bad.push(`${what}: ${S.insns} instructions to ${(R[PC] >>> 0).toString(16)}, d0 ${R[0]}; want ${n}, ${(pc + n).toString(16)} and ${d0}`);
  };
  const lab = (o, ...v) => m.dbgWrite(CODE + o, Uint8Array.from(v));
  U8.fill(0xcb, co, co + MANY + 16); U8[co + 1000] = 0x40; U8[co + MANY - 10] = 0x40; invalidateRange(co, MANY + 16);
  tab('more instructions than slots', MANY, 1 + 1);
  if (loopLists().slots >= MANY - 1) bad.push('the slots never ran out: that run tested nothing');
  tab('and again', MANY, 2);
  lab(1100, 0x40); tab('the lab writes an instruction', 2000, 2);
  { const { slots, listed } = loopLists(); lab(1100, 0x40); tab('the lab writes the same byte', 2000, 2); const now = loopLists(); if (now.slots !== slots || now.listed !== listed) bad.push(`the same byte written: ${JSON.stringify(now)} slots, before it ${slots}, ${listed}`); }
  lab(1100, 0xcb); tab('and takes it out', 2000, 1);
  // `movbu d1,(a0)` in front of the byte it writes, run before with the old one
  lab(1200, 0xf0, 0x54);
  for (const [v, want] of [[0xcb, 1], [0x40, 2], [0xcb, 1]]) {
    R.fill(0); R[PC] = CODE + 900; R[4] = CODE + 1300; R[1] = v; R[SP] = DATA + 0x800; S.insns = 0; run(600);
    if (R[0] !== want || S.insns !== 600) bad.push(`the code writes ${v.toString(16)} before itself: d0 ${R[0]}, want ${want}, after ${S.insns}`);
  }
  // the page as a core's own: each switch puts its slots out, and the lists do not grow
  flushDecode(); setLocalPage(CODE >>> 16);
  let first = 0;
  for (let k = 0; k < 6; k++) { tab(`a core's own page, turn ${k}`, 500, 0); setCoreInterp(coreInterp()); if (k === 0) first = loopLists().listed; }
  if (first === 0 || loopLists().listed !== first) bad.push(`a core's own page: ${loopLists().listed} slots listed after six turns, ${first} after one`);
  U8[co + 100] = 0x40; setCoreInterp(coreInterp()); tab("another core's page there", 500, 1);     // (as a switch maps it: no write)
  setLocalPage(-1); U8.fill(0, co, co + MANY + 16); invalidateRange(co, MANY + 16);
  flushDecode();
  const never = Object.keys(H).filter((h) => h !== 'LEAVE' && !ran[h]);
  return { cases, bad, never, ran: Object.keys(ran).length, left: Object.values(left).reduce((a, b) => a + b, 0), runs, total, windows, part, locks };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = wcoreTests();
  console.log(`wcore: ${r.cases} instructions and ${r.runs} runs (${r.total} instructions, ${r.windows} ended in a write window): ${r.bad.length} differ; ${r.ran} handlers ran, never: ${r.never.join(' ') || 'none'}; ${r.left} left alone; ${r.part} accesses at the SRAM's ends, ${r.locks} at the semaphores`);
  for (const b of r.bad.slice(0, 20)) console.log('  ' + b);
  process.exit(r.bad.length || r.never.length ? 1 : 0);
}
