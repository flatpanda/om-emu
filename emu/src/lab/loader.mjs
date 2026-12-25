// The boot's section loads run by the firmware (--loader native, E143, E146 and E147 with CPUs 2 and 1 native; off by
// default; docs/hle-gaps/4.6.md 4.6.34). CPU 2's USTART_L2 (task 0x2013) reads the ten sections of the main block from
// the serial NOR flash through its read DMA (src/dev/snor.mjs S-SNOR), and posts the per-section step 0x50024eda for
// each to CPU 0, section 8's to CPU 1, which runs the section's static constructors and sets its bit in the stages'
// ready word 0xa32df1f4. In place of H-CPU2LOADER, H-CPU1SEG8, H-SEG910, S-BOOTSTAGE, S-SECLOADED, S-STAGE9 and of the
// lab's own calls of the constructors (osd.mjs mm_ctors, menu.mjs run_static_ctors).
//
//   H-LOADPHASE  what the boot has in place before the loads, moved before the lab's display start, where the lab
//                otherwise calls the constructors: H-BOOTTIME's timers, H-IPIINIT, H-CPUCONN0, then cores 2 and 1 from
//                their entries (their tasks start at the play bring-up as before). The lab's image is in RAM from the
//                start, so the ten ranges are first filled with 0xa5: a byte the loads do not bring stays that. A range
//                the lab wrote before the loads is an error. Lab time runs until the ten bits are set and the task is
//                at its end; none within LIMIT_MS is an error with the place core 2 stands at
//   H-SNORPOLL   core 2's wait for a read's end (src/fw/facts.mjs snorPoll) sleeps while the start register reads the
//                same in two passes, until it changes or an interrupt comes, as H-CPU2POLL: the loop does nothing else,
//                and at 2 ns an instruction the ten reads would run it for some 230 million
//   H-LOADTAIL   after the last post USTART_L2 calls a loader of its own, which reads a DSP program from the NAND's
//                resource block 0x8007: it returns at once (src/fw/facts.mjs loaderTail names it). The lab fills the
//                resource tables later (H-RESINIT), and nothing runs the program (S-DSPLOAD). The print after it goes
//                to the UART, which the lab has not (H-CPU2UART): recorded and skipped
import { FirmwareError, ValueError } from './errors.mjs';
import { runtime, disasm } from './hle.mjs';
import { IMAGE_BASE, fact } from '../fw/model.mjs';
import { CTORS_E143 } from '../fw/facts-const.mjs';
import { loaderTail, snorPoll } from '../fw/facts.mjs';
import { POISON, bootLoads } from '../fw/sections.mjs';
import { sectionsFact } from './sim.mjs';
import { CREQ, USTART_L2 } from './cpu2.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const LOADER_STAND_INS = ['S-SNOR', 'A-SNORRATE', 'H-LOADPHASE', 'H-SNORPOLL', 'H-LOADTAIL'];
const SLICE_MS = 5, LIMIT_MS = 5000;
const FLASH = 0x50000000;                          // the flash view's base, the chip's offset 0
const phys = (a) => a % 2 ** 29;                   // a cached or an uncached view's address

export class BootLoader {
  constructor(session, env) {
    this.s = session;
    const sections = sectionsFact();
    this.plan = bootLoads(env.rom, IMAGE_BASE, sections).sections;
    this.copied = sections.copied;
    const wait = snorPoll(env.rom);
    if (wait === null) throw new ValueError('--loader native: the block has no wait for a serial NOR read (src/fw/facts.mjs snorPoll)');
    this.poll = [runtime(wait.loop), wait.start, 4];
    this.ctors = [];                 // the constructors CPU 0 ran, [disassembly notation, lab ns]
    this.tail = null;                // H-LOADTAIL: lab ns
    this.prints = [];
    this.started = null;             // CPU 0's task starts in the phase
    this.t = null;                   // [start, end] in lab ns
  }
  // core 2's further stops (cpu2.mjs stops)
  stops(cpu2) {
    const { tail, print } = loaderTail(this.s.lab.image, USTART_L2, CREQ);
    return [[runtime(tail), ['H-LOADTAIL', (api) => {
      this.tail = this.s.lab.lab_time();
      cpu2.note('skip', `H-LOADTAIL: ${h8(tail)} (from ${h8(disasm(api.R[11]))})`);
      return cpu2.finish(api);
    }]], [runtime(print), ['H-CPU2UART', (api) => {
      let text = '';
      for (let a = api.R[4] >>> 0, c; text.length < 64 && (c = api.read(a, 1)[0]); a++) text += String.fromCharCode(c);
      this.prints.push(text);
      cpu2.note('skip', `H-CPU2UART: ${JSON.stringify(text)}`);
      return cpu2.finish(api);
    }]]];
  }
  tables() { return fact('ctors', CTORS_E143).map(([t, n]) => Array.from({ length: n }, (_, i) => disasm(this.word(t + 4 * i)))); }
  word(a) { const b = this.s.lab.image, o = a - IMAGE_BASE; return (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0; }
  // in the lab's display start (menu.mjs kernel_display), where run_static_ctors runs otherwise
  run() {
    const s = this.s, lab = s.lab, sim = lab.sim, stage = lab.stage_word(), all = 2 ** this.plan.length - 1;
    for (const a of [stage, this.copied]) if (sim.u32(a) !== 0) throw new FirmwareError(`H-LOADPHASE: (${h8(a)}) = ${h8(sim.u32(a))} before the loads`);
    for (const { n, start, end } of this.plan) {
      const ram = sim.read(start, end - start), at = start - IMAGE_BASE;
      for (let i = 0; i < ram.length; i++) if (ram[i] !== lab.image[at + i]) throw new FirmwareError(`H-LOADPHASE: section ${n}'s byte ${h8(start + i)} was written before its load`);
      sim.write(start, ram.fill(POISON));
    }
    const cpu0 = this.tables().slice(0, -1).flat();
    for (const fn of cpu0) {
      if (lab.hooks.has(runtime(fn))) throw new FirmwareError(`H-LOADPHASE: the constructor ${h8(fn)} is hooked`);
      lab.observe(fn, () => this.ctors.push([h8(fn), lab.lab_time()]), 'obs-ctor');
    }
    lab.boot_time();
    s.ipi_bring_up();
    this.t = [lab.lab_time(), null];
    s.cpu2_core();
    s.cpu1_core();
    s.cpu1.with_dbgsup(() => {
      while (!(sim.u32(stage) === all && this.tail !== null)) {
        if (lab.lab_time() > this.t[0] + LIMIT_MS * 1e6) {
          const st = s.cpu2.cores.state();
          throw new FirmwareError(`H-LOADPHASE: after ${LIMIT_MS} ms the stage word ${h8(stage)} = ${h8(sim.u32(stage))}, the copied mask ${h8(sim.u32(this.copied))}, core 2 at ${h8(disasm(st.pc))}`);
        }
        lab.elapse(SLICE_MS, 'H-LOADPHASE');
        const p = s.cpu2.problem() ?? s.cpu1.problem();
        if (p) throw new FirmwareError(`H-LOADPHASE: ${p}`);
      }
    });
    this.t[1] = lab.lab_time();
    for (const fn of cpu0) lab.hooks.delete(runtime(fn));
    this.check(cpu0, all);
    this.started = lab.lt.started.splice(1);       // the display start's own list (menu.mjs check_init) begins after the phase
    for (const fn of cpu0) lab.ctor_results.push({ module: null, index: null, fn: h8(fn), status: 'ok', prints: [] });
  }
  // the loads the device ran are the plan's, each section's bytes from its place in the chip, in order (the
  // driver reads a section that lies across a multiple of 8 MiB in the chip in two); every constructor ran once, in the tables' order; the copied mask is full
  check(cpu0, all) {
    const s = this.s, runs = s.lab.sim.m.devices.snor.log, loads = this.loads();
    const want = this.plan.map(({ n, start, end, src }) => ({ n, start, end, offset: src - FLASH }));
    if (JSON.stringify(loads) !== JSON.stringify(want)) throw new FirmwareError(`H-LOADPHASE: the ${runs.length} reads give the sections ${JSON.stringify(loads)}, not ${JSON.stringify(want)}`);
    const ran = this.ctors.map(([fn]) => fn).join(), list = cpu0.map(h8).join();
    if (ran !== list) throw new FirmwareError(`H-LOADPHASE: CPU 0 ran ${this.ctors.length} constructors, not the tables' ${cpu0.length} in their order: ${ran}`);
    const last = this.tables().at(-1).map(h8).join();
    if (s.cpu1.seg8.join() !== last) throw new FirmwareError(`H-LOADPHASE: CPU 1 ran the constructors ${s.cpu1.seg8}, not ${last}`);
    const mask = s.lab.sim.u32(this.copied);
    if (mask !== all) throw new FirmwareError(`H-LOADPHASE: the copied mask ${h8(this.copied)} = ${h8(mask)}, not ${h8(all)}`);
  }
  // the reads into the sections' ranges, joined where one goes on from the last: [{n, start, end, offset}]
  loads() {
    const out = [];
    for (const r of this.s.lab.sim.m.devices.snor.log) {
      const sec = this.plan.find((x) => phys(r.ram) >= phys(x.start) && phys(r.ram) < phys(x.end)), last = out.at(-1);
      if (!sec) continue;
      const start = sec.start + phys(r.ram) - phys(sec.start);
      if (last && last.n === sec.n && last.end === start && last.offset + last.end - last.start === r.offset) last.end += r.len;
      else out.push({ n: sec.n, start, end: start + r.len, offset: r.offset });
    }
    return out;
  }
}
