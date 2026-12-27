// The CPU core's warm-up: every instruction form run a few times before the first machine of a realm exists, so that
// the JavaScript engine has seen every branch of step() and run() when it compiles them. Without it the engine compiles
// both for the forms seen so far, throws the code away at the first form it has not (V8: "insufficient type
// feedback") and compiles them again: in one session of E143 (menu menu s2 play) 48 times in the optimizing compiler
// and 91 in the one before it, a sixth of the process's CPU time (X, 2026-12-26, node 26).
// Nothing of it is guest-visible: it runs on a scratch memory of its own, with no device, and createMachine() then
// resets memory, CPU and decode cache as it does between two machines.
import { Fault, K_RAM, DRAM_OFF, initMemory, addRegion, dbgWrite } from './mem.mjs';
import { R, S, SP, PC, PSW, MDR, UNDEF, HAZ, FAULT, A0, resetCpu, step } from './cpu.mjs';
import { setCpuFaults } from './cpufaults.mjs';
import { resetInterp, run, setBreakpoints, setWatch } from './interp.mjs';

const CODE = 0x1000, DATA = 0x10000, STACK = 0x20000;
// one opcode for every branch of step() and decode() that takes no prefix byte
const from = (a, b, step = 1) => Array.from({ length: (b - a) / step + 1 }, (_, k) => a + k * step);
const PLAIN = [...from(0x00, 0x03), ...from(0x10, 0x3c, 4), ...from(0x40, 0x43), ...from(0x50, 0x5c, 4), 0x61, 0x71, 0x80, 0x81, 0x90, 0x91,
  0xa0, 0xa1, 0xb0, 0xb1, ...from(0xc0, 0xdf), 0xe1, 0xf7, 0xff];
const by = (step, ...more) => [...Array(256 / step).keys()].map((k) => k * step).concat(more);
// ... and the prefix bytes that reach every branch of theirs
const PREFIXED = [[0xf0, by(16, 0xf4, 0xf8, 0xfc, 0xfd)], [0xf1, by(16)], [0xf2, by(16, 0x34, 0x64, 0x74, 0x84, 0x88, 0xd4, 0xe4, 0xe8, 0xf1, 0xf2, 0xf3)],
  [0xf3, by(64)], [0xf4, by(64)], [0xf5, by(16, 0x04)], [0xf6, by(16, 0xc1, 0xd1, 0xf1)], [0xf8, by(8, 0x92, 0x93, 0xc4, 0xec, 0xf4, 0xfe)],
  [0xf9, by(16, 0x14)], [0xfa, by(8, 0x81, 0xa4, 0xc4, 0xcc, 0xd4, 0xdc, 0xe4, 0xec, 0xf4, 0xfc, 0xfd, 0xfe, 0xff)], [0xfb, by(16, 0x14)],
  [0xfc, by(4, 0x81, 0x82, 0x83, 0x91, 0x92, 0x93, 0xfd, 0xfe, 0xff)], [0xfd, by(16, 0x14)], [0xfe, [0, 1, 2, 3, 0x80, 0x81, 0x82]]];
let done = false;
export function warmCore() {
  if (done) return;
  done = true;
  initMemory(0x100000);
  for (const [k, base] of [0, DATA, STACK].entries()) addRegion({ base, size: 0x10000, kind: K_RAM, off: DRAM_OFF + k * 0x10000, name: 'warm-up' });
  resetCpu(0);
  resetInterp();
  setCpuFaults('strict');                      // no assumption is counted
  let x = 0x9E3779B9;                          // xorshift32, a fixed sequence
  const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return x; };
  const code = new Uint8Array(8);
  const form = (op, p, pass, imm = -1) => {
    code[0] = op; code[1] = p;
    for (let i = 2; i < 8; i++) code[i] = pass === 0 ? 0 : rnd() & 0xfc;
    if (imm >= 0) { code[2] = imm; code[3] = 0; }
    for (let engine = 0; engine < 2; engine++) {
      dbgWrite(CODE, code);
      for (let k = 0; k < 4; k++) { R[k] = pass === 0 ? k : rnd(); R[A0 + k] = DATA + 0x100 * k; }
      R[SP] = STACK + 0x4000; R[PC] = CODE; R[PSW] = pass === 0 ? 0 : 15; R[UNDEF] = 0; R[HAZ] = pass & op & 1; R[FAULT] = 0;
      R[MDR] = -pass; S.insns = 0; S.limit = pass * 1000;
      S.mutant = 1;                            // keeps run() in its JavaScript loop: the WebAssembly one needs no warm-up
      if (engine === 0) { try { step(); } catch (e) { if (!(e instanceof Fault)) throw e; } } else run(1);
    }
  };
  for (let pass = 0; pass < 2; pass++) {
    for (const op of PLAIN) form(op, pass === 0 ? 0 : 0xf8, pass);
    for (const [op, list] of PREFIXED) for (const p of list) form(op, p, pass);
    form(0xf9, 0xe0, pass, 0x40); form(0xfb, 0xe0, pass, 0x80);       // udf14's two conversions
  }
  // a breakpoint and a watched pc met, the watched one with a request pending that the controller does not admit
  code.fill(0xcb); dbgWrite(CODE, code);       // nop
  S.intc = { admitted: () => false }; S.irqReq = true; S.limit = 0;
  setBreakpoints([CODE + 6]); setWatch(CODE + 3);
  for (let i = 0; i < 2; i++) { R[PC] = CODE; run(100); }
}
