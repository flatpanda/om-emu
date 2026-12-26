// The firmware's own crash report for a trap the lab stops at (--cpu-faults report; emu/FIDELITY-NOTES.md 8.4). On the
// camera an unmapped access, a misaligned one or an unknown opcode is a system error: a non-maskable interrupt whose
// handler prints the pc, the PSW, the registers, the running task and the error's class on the serial line, asks the
// sub-CPU for a reset and branches to itself (D; the addresses in src/core/cpufaults.mjs, beside the mode). The
// lab has no NMI: it stops there. In this mode, opt-in, the harness then runs that handler (S-NMIREPORT), so that the
// failed step carries the text a serial log of the camera would have, the registers and the task among it:
//   - the CPU's entry as an interrupt's (src/core/cpu.mjs execInterrupt): {PSW, PC} pushed at sp - 8, the pc at the
//     vector page's + 8 (the slots before level 0's + 0x20: reset, then the NMI), interrupts off. The PC pushed is the
//     faulting instruction's own (A-NMIPC);
//   - the two words the reporter reads: 0x8900 = 4 (FATAL_SYSTEM_ERROR; 1 EXT_NMI, 2 WATCHDOG) and 0x8044 the class,
//     4 MISSA, 8 UNIMP, 32 MEM, 512 UNIMPEX (its own tests, D);
//   - the string output (rtos.mjs PRINTS' puts2, which its number output calls too) gives its argument to the report and returns; the
//     watchdog's set returns (nothing restarts the camera); the run ends at the reporter's branch to itself.
// The step fails as before, with the lab's own text first. Nothing here runs without the option or without a trap; the
// registers are put back after it, the memory the handler wrote (the stack below the trap, its save area) is not.
// CPU 0's trap only: a native second core's is named by the same classes in every mode (coreFaultText), and the handler is
// not run for it.
import { A, fact, IMAGE_BASE } from '../fw/model.mjs';
import { WATCHDOG_E143 } from '../fw/facts-const.mjs';
import { BOARD } from '../fw/board.mjs';
import { runtime, where } from './hle.mjs';
import { NativeKernel } from './kernel.mjs';
import { PRINTS } from './rtos.mjs';
import { STUB } from './display.mjs';
import { afterCall, lastCall } from './verdicts.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

// the lab's trap codes (src/core/cpu.mjs) that a system error's class stands for: {bit of 0x8044, its name}
export const NMI_CLASSES = { 1: { bit: 8, name: 'UNIMP' }, 2: { bit: 32, name: 'MEM' }, 3: { bit: 4, name: 'MISSA' } };
const NMI_SLOT = 8, NMICR = 0x8900, SYSERR = 0x8044, FATAL = 4;
const DBGSUP = A(0x99700000), DBGSUP_SIZE = 0x800;            // the debug support block (cpu1.mjs A-DBGSUP)
const STOPS_MAX = 200, TEXT_MAX = 4096, STUB_ALLOW = 0x100, STUB_NALLOW = 32;

// The report's text for the trap the CPU is stopped at (r: its registers there), or a line that says why there is none.
// classBit: the class bit given (a test's control), the trap's own by default.
export function nmiReport(lab, r, classBit = NMI_CLASSES[r.fault]?.bit) {
  if (classBit === undefined) return `no NMI report: the lab's stop ${r.fault} is no system error of the camera's`;
  if (r.sp & 3) return `no NMI report: the stack pointer ${h8(r.sp)} is misaligned`;
  const sim = lab.sim, puts = runtime([...PRINTS].find(([, name]) => name === 'puts2')[0]), set = runtime(fact('scpu.watchdog', WATCHDOG_E143).set);
  const slot = allowSlot(sim), window = STUB + STUB_ALLOW + 12 * slot, le = (...v) => new Uint8Array(new Uint32Array(v).buffer);
  let text = '', end = null, why = `no branch to itself after ${STOPS_MAX} calls`;
  try {
    if (slot >= 0) sim.write(window, le(DBGSUP, DBGSUP_SIZE, 1));    // the handler reads and clears it
    sim.write((r.sp - 8) >>> 0, le(r.psw & 0xffff, r.pc));
    sim.write(NMICR, le(FATAL));
    sim.write(SYSERR, le(classBit));
    sim.set_registers({ ...r, sp: (r.sp - 8) >>> 0, pc: BOARD.vector_page + NMI_SLOT, psw: r.psw & ~0xf00, fault: 0 });
    const spins = new Set();
    for (let k = 0; k < STOPS_MAX; k++) {
      const at = sim.run([puts, set, ...spins]);
      if (at.fault || (at.pc !== puts && at.pc !== set)) {
        end = !at.fault && spins.has(at.pc);
        why = `the handler stopped at ${h8(at.pc)} fault=${at.fault}`;
        break;
      }
      if (at.pc === puts && text.length < TEXT_MAX) text += cstring(sim, at.a0);
      const next = afterCall(lab.image, at.mdr - IMAGE_BASE);
      if (next?.spin !== undefined) spins.add((IMAGE_BASE + next.spin) >>> 0);
      lab.finish(at);
    }
  } catch (e) {
    why = `${e.name}: ${e.message}`.split('\n')[0];
  } finally {
    if (slot >= 0) sim.write(window, le(0, 0, 0));
    sim.set_registers(r);
  }
  const said = text.replace(/\r/g, '').trim();
  return `${end ? "the firmware's NMI report" : `the firmware's NMI report, incomplete (${why})`} (--cpu-faults report):\n${said || '(nothing)'}`;
}
// What the lab adds to a native second core's fault (src/core/cores.mjs faultText): the system error's class as above, the
// core's running task ('an interrupt' while its nesting byte is not 0), the CALL it made or was entered by last, and
// CPU 0's own line for a stop (hle.mjs _stopped). f: the Fault, R: the core's registers, lines: its trap lines
export function coreFaultText(lab, core, f, R, lines) {
  const nk = new NativeKernel(lab, core), said = [];
  if (NMI_CLASSES[f.code]) said.push(NMI_CLASSES[f.code].name);
  try {                                                  // before the core's kernel is up its block points nowhere
    const tcb = lab.sim.u32(nk.kcb(96));
    if (lab.sim.read(nk.kcb(28), 1)[0]) said.push('in an interrupt');
    else if (tcb) { const b = lab.sim.read(tcb + 16, 2); said.push(`task 0x${(b[0] | b[1] << 8).toString(16)}`); }
  } catch { said.push('no task'); }
  const call = lastCall(lab.image, IMAGE_BASE, R[11] >>> 0);
  if (call !== null) said.push(`its last call at ${where(call)}`);
  return `${said.length ? ` (${said.join(', ')})` : ''}: stopped at ${where(R[9])} fault=${f.code}: ${lines.join('\n')}`;
}
// a free entry of the lab stub's allow table (src/dev/stub.mjs), or -1
function allowSlot(sim) {
  for (let i = 0; i < STUB_NALLOW; i++) if (!(sim.u32(STUB + STUB_ALLOW + 12 * i + 8) & 1)) return i;
  return -1;
}
function cstring(sim, a) {
  const b = sim.read(a, 120), z = b.indexOf(0);
  return String.fromCharCode(...(z < 0 ? b : b.subarray(0, z)));
}
