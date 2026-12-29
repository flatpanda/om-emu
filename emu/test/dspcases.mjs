// What the tests of the image engine's jobs as functions share (test_dspjobs.mjs; docs/hle-gaps/4.6.md 4.6.43): the jobs'
// windows as their setters write them, with the setters' constants read from the user's own main code block, and the
// two ways to run one: the program on the interpreter, a run a channel, and the function of src/dev/ndsp/.
import fs from 'node:fs';
import { MODEL, MODEL_INFO } from '../src/fw/model.mjs';
import { ORIGINAL } from '../checks/lib/env.mjs';
import { BYTES } from '../src/dev/ndsp/core.mjs';
import { Memory, program, run } from './ndspjobs.mjs';

export const WIDE = MODEL !== 'E143';           // E146's and E147's programs, which keep 14 bits
let rom;
// `n` words of the main code block from the address `at`
function words(at, n) {
  rom ??= fs.readFileSync(ORIGINAL);
  return Array.from({ length: n }, (_, k) => rom.readUInt32LE(at - MODEL_INFO.image_base + 4 * k));
}
// the constant words with which the setters of the jobs 8 and 11 begin a window, [offset, word] (D: E143's 0x50427acd and
// 0x504275fe, E146's 0x504239e1 and 0x5042342d; E147's by the same words in its block)
const CONSTANTS = { 8: { E143: [0x60625f90, 180, 0], E146: [0x6060e968, 212, 4], E147: [0x6062a1f0, 212, 4] }, 11: { E143: [0x60625ed8, 46, 0], E146: [0x6060e8ac, 47, 0], E147: [0x6062a134, 47, 0] } };
export const constants = (job) => { const [at, n, to] = CONSTANTS[job][MODEL]; return words(at, n).map((x, k) => [to + 4 * k, x]); };
// a window: [offset, value] of 32 bits, or [offset, value, 16] and [offset, value, 8]
export function windowOf(list) {
  const w = new Uint8Array(BYTES), v = new DataView(w.buffer);
  for (const [at, x, bits = 32] of list) if (bits === 32) v.setUint32(at, x, true); else if (bits === 16) v.setUint16(at, x, true); else v.setUint8(at, x);
  return w;
}
// areas {address, bytes} copied into a memory of their own, with MARGIN bytes of 0 before and after each: the programs read a row
// ahead (job 11 eight rows), and some a line before
const MARGIN = 0x20000;
export const memoryOf = (areas) => { const m = new Memory(); for (const a of areas) { const b = new Uint8Array(a.bytes.length + 2 * MARGIN); b.set(a.bytes, MARGIN); m.add(a.address - MARGIN, b); } return m; };
// The bytes at `out` ({address, size}, or a list) after the job's program ran on each channel's window
export function byProgram(n, areas, windows, out, options) {
  const memory = memoryOf(areas), code = options?.code ?? program(n);
  let cycles = 0;
  const cores = windows.map((w) => { const r = run(code, memory, w, options); cycles += r.cycles; return r.core; });
  return { got: [out].flat().map((o) => memory.at(o.address, o.size).slice()), cycles, cores, memory };
}
// and after the function took the first channel's
export function byFunction(f, areas, windows, out, ...more) {
  const memory = memoryOf(areas), result = f(memory, windows[0], ...more);
  return { got: [out].flat().map((o) => memory.at(o.address, o.size).slice()), memory, result };
}
