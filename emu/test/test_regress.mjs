// Regression test for fixed CPU core bugs: instructions whose slots collide in the direct-mapped decode cache
// re-tag them at every turn, and code writes still reach re-tagged slots and instructions that span two chunks
// (self-contained).
//   node emu/test/test_regress.mjs
import { createMachine } from '../src/machine.mjs';
import { R, PC, D0 } from '../src/core/cpu.mjs';
import { run, cacheStats, setForceHelper } from '../src/core/interp.mjs';

const le = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
export function cache() {
  const bad = [];
  // Two loop bodies whose slots collide pairwise (i = (pc ^ pc >>> 13) & 0x3ffff): every one of the six
  // instructions re-tags its slot at every turn, so each instruction run is a decode (else the write below tests nothing)
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 });
  const A = 0x1000, B = 0x60031018;
  m.dbgWrite(A, new Uint8Array([0x80, 0x05, 0x85, 0x05, 0xdc, ...le(B - (A + 4))]));            // mov 5,d0; mov 5,d1; jmp B
  m.dbgWrite(B, new Uint8Array([0x80, 0x07, 0x85, 0x07, 0xdc, ...le((A - (B + 4)) >>> 0)]));     // mov 7,d0; mov 7,d1; jmp A
  // (without the WebAssembly loop, which finds its slots by the pc: there the same two bodies are decoded once)
  const turns = () => { R[PC] = A; const before = cacheStats().misses; run(300000); return cacheStats().misses - before; };
  setForceHelper(true);
  const n = turns();
  setForceHelper(false);
  const loop = turns();
  if (n !== 300000) bad.push(`colliding loop: ${n} decodes in 300000 instructions, want one each (A and B no longer share their slots: is slotIndex another?)`);
  if (loop !== 6) bad.push(`the same in the WebAssembly loop: ${loop} decodes, want one of each instruction`);
  // A code write still reaches the re-tagged slots: mov 5,d0 at A becomes mov 9,d0.
  m.dbgWrite(A + 1, new Uint8Array([0x09]));
  m.setBreakpoints([A + 2]);
  R[PC] = A; m.cont();
  if (R[D0] !== 9) bad.push(`write after re-tags: d0 ${R[D0]}, want 9`);
  // An instruction spanning two chunks (0x20fe..0x2102: mov imm32,d0) is dropped by a write to either chunk.
  m.setBreakpoints([0x2104]);
  m.dbgWrite(0x20fe, new Uint8Array([0xfc, 0xcc, ...le(0x11111111)]));
  // Second chunk: an immediate byte; first chunk: the register field (mov imm32,d0 -> mov imm32,d1).
  for (const [at, byte, reg, want] of [[0x2102, 0x22, 0, 0x11221111], [0x20ff, 0xcd, 1, 0x11221111]]) {
    R[PC] = 0x20fe; R[D0] = 0; R[D0 + 1] = 0; m.cont();
    m.dbgWrite(at, new Uint8Array([byte]));
    R[PC] = 0x20fe; R[D0] = 0; R[D0 + 1] = 0; m.cont();
    if ((R[D0 + reg] >>> 0) !== want) bad.push(`spanning insn, write at 0x${at.toString(16)}: d${reg} 0x${(R[D0 + reg] >>> 0).toString(16)}, want 0x${want.toString(16)}`);
  }
  return { checks: 5, bad };   // the slots re-tagged, the loop's, a write after it, two spanning writes
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const c = cache();
  console.log(`decode-cache checks ${c.checks - c.bad.length}/${c.checks}`);
  c.bad.forEach((x) => console.log('  ', x));
  process.exit(c.bad.length ? 1 : 0);
}
