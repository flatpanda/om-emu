// The image engine's request path with CPU 1 native (E143, E146, E147; src/dev/dspeng.mjs S-DSPENG;
// docs/hle-gaps/4.6.md 4.6.26, addresses E143's).
// What asks for it (D, X): at S2 of a sequential or a bracket the AF module on CPU 0 (0x5091405e) posts an AF record
// to CPU 1 (0x5090fe35), whose task FCS_IP_2NDCPU_SUB builds the parameters (0x50946e3c) and submits DSP job 1
// (0x504262f0 at 0x50947252) with the completion 0x5094748f. The task DSP1 starts the engine (0x5042746d), its
// interrupt handler (0x5042690d) calls the completion, and CPU 1 posts the AF module's callback 0x50914000 back to
// CPU 0. All of that is the firmware's own and runs; the lab adds:
//   H-DSPINIT   the DSP service's init 0x5042615c, which USTART_L calls at 0x5002423d and the lab's boot does not
//               (IRQs 307..309 attached at level 4 on CPUs 0..3, the engine's init 0x504273f4), run natively on CPU 0 before
//               the session's first AF record is posted, once. The camera runs it at boot; it is held back to here so
//               that a session with no such request keeps its boot
//   S-DSPLOAD   the init's three loads of a job's program from the NAND resource block 0x8007 (jobs 0, 1 and 10: its
//               calls of 0x501a921f), skipped: nothing runs the programs
//   S-DSPENG    job 1's run, which ends with no output (src/dev/dspeng.mjs). Its program is the AF second stage's: 41
//               output maps in CPU 1's AF buffer, cleared to 0 at the task's start (0x50947814), whose only readers are
//               FCS_IP_2's AF functions (through 0x509478fa, D), so the AF sees a stage that found no point (its test is
//               a flag of 1, 0x509522e4) and no picture's data depends on it (I). Only that program is allowed: another
//               job's go is refused by the unit
import { A } from '../fw/model.mjs';
import { runtime, disasm } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { packRegs } from './sim.mjs';
import { TASK_STACKS, TASK_CALLERS } from './display.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { i32 } from '../util/bytes.mjs';

// the init (its size to its last retf, D) and the resource read it calls; the AF record's post on CPU 0; the driver's
// table of the jobs' setters (run-time pointers by job), and the AF second stage's job
const DPS_INIT = A(0x5042615C), DPS_INIT_SIZE = 0x159, RES_READ = A(0x501A921F), LOADS = 3;
const AF_POST = A(0x5090FE35), JOB_SETTERS = A(0x60625E48), AF_JOB = 1;
const SETTER_MAX = 0x60, INIT_LIMIT = 200000;

// a setter's program: mov imm32,d0; mov d0,(16,a0), its one store to +0x10 of that form, or null on none or two
export function setterProgram(code) {
  const at = [];
  for (let i = 0; i + 9 <= code.length; i++) if (code[i] === 0xFC && code[i + 1] === 0xCC && code[i + 6] === 0xF8 && code[i + 7] === 0x10 && code[i + 8] === 0x10) at.push(i);
  return at.length === 1 ? i32(code, at[0] + 2) >>> 0 : null;
}

export class DspLab {
  constructor(cpu1) {
    this.lab = cpu1.lab;
    this.unit = this.lab.sim.m.devices.dspeng ?? null;
    this.ready = false;                // H-DSPINIT ran
    this.loads = [];                   // S-DSPLOAD: [job, destination]
    this.program = null;               // the AF job's program
    if (this.unit) this.lab.hook(AF_POST, (h, r) => { if (!this.ready) this.init(r); this.lab.passthrough(r); }, 'H-DSPINIT');
  }
  // H-DSPINIT at the entry of 0x5090fe35 (r its registers, put back after)
  init(r) {
    const lab = this.lab, sim = lab.sim, saved = { ...r }, base = runtime(DPS_INIT), code = sim.read(base, DPS_INIT_SIZE);
    const sites = [];
    for (let i = 0; i + 7 <= code.length; i++) if (code[i] === 0xDD && disasm((base + i + i32(code, i + 1)) >>> 0) === RES_READ) sites.push(DPS_INIT + i);
    const program = setterProgram(sim.read(sim.u32(JOB_SETTERS + 4 * AF_JOB) >>> 0, SETTER_MAX));
    if (sites.length !== LOADS || program === null) throw new FirmwareError(`H-DSPINIT: the init ${h8(DPS_INIT)} has ${sites.length} program loads, not ${LOADS}, and job ${AF_JOB}'s setter ${program === null ? 'no one' : 'a'} program`);
    this.ready = true;
    for (const at of sites) lab.hook(at, (h, q) => { this.loads.push([q.d1 & 0xFFFF, q.a0 >>> 0]); h.skip_call(q); }, 'S-DSPLOAD');
    lab.call(DPS_INIT, null, null, null, INIT_LIMIT, null, [TASK_CALLERS[lab.depth], TASK_STACKS[lab.depth]]);
    if (sim.packet('G' + packRegs(saved)) !== 'OK') throw new FirmwareError('H-DSPINIT: the registers could not be put back');
    if (!this.loads.some(([job, to]) => job === AF_JOB && to === program)) throw new FirmwareError(`H-DSPINIT: the init loaded ${this.loads.map(([j, to]) => `job ${j} to ${h8(to)}`).join(', ')}, not job ${AF_JOB}'s program ${h8(program)}`);
    this.program = program;
    this.unit.allow(program, `job ${AF_JOB}, the AF second stage`);
  }
}
