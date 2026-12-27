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
//                the lab wrote before the loads is an error. The loads then run beside CPU 0's own start: each of the
//                lab's steps first waits, as the start task whose step it is does (the stage wait 0x50024de8; the tasks
//                and their stages, docs/hle-gaps/4.6.md 4.6.3), for the stages of its tier (fact section_tiers,
//                src/fw/facts-system.mjs sectionOrder), and for no more (TIERS below). An instruction in a section
//                whose load has not ended is refused with the section named, and a store into one, which the load then
//                overwrites, is an error at the load's end. None of the ten within LIMIT_MS is an error with the place
//                core 2 stands at. The control loader-all has the display start wait for all ten, as until 2026-12-27.
//                The open then goes on until the application has left its power-on state (screen below)
//   H-LOADHOLD   on the camera USTART4 starts the application right after its waits for stages 6 and 7, while sections 8
//                to 10 are still on their way. The lab runs the storage, key and lens bring-ups in between, 2.5 s of
//                lab time in which the loads would long be over. So the chip begins the read of section 8 only when
//                the lab comes to the application's start (play.mjs begin; the busy bit reads 1 until then), and the
//                three load beside it. USTART5's steps wait for them: PLAY_MAIN's start, and the other cores' tasks it
//                starts (split; until then the play bring-up starts those of USTART2 and USTART3 alone)
//   H-SNORPOLL   core 2's wait for a read's end (src/fw/facts.mjs snorPoll) sleeps while the start register reads the
//                same in two passes, until it changes or an interrupt comes, as H-CPU2POLL: the loop does nothing else,
//                and at 2 ns an instruction the ten reads would run it for some 230 million
//   H-LOADTAIL   after the last post USTART_L2 calls a loader of its own, which reads a DSP program from the NAND's
//                resource block 0x8007: it returns at once (src/fw/facts.mjs loaderTail names it). The lab fills the
//                resource tables later (H-RESINIT), and nothing runs the program (S-DSPLOAD). The print after it goes
//                to the debug UART natively (src/dev/uart.mjs)
import { FirmwareError, ValueError } from './errors.mjs';
import { runtime, disasm } from './hle.mjs';
import { IMAGE_BASE, fact } from '../fw/model.mjs';
import { CTORS_E143, SECTION_TIERS_E143 } from '../fw/facts-const.mjs';
import { loaderTail, sectionOrder, snorPoll } from '../fw/facts-system.mjs';
import { POISON, bootLoads } from '../fw/sections.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { sectionsFact } from './sim.mjs';
import { STATE_POWER_ON } from './menu.mjs';
import { CREQ, USTART_L2 } from './cpu2.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const LOADER_STAND_INS = ['S-SNOR', 'A-SNORRATE', 'H-LOADPHASE', 'H-LOADHOLD', 'H-SNORPOLL', 'H-LOADTAIL'];
const SLICE_MS = 2, LIMIT_MS = 5000;               // (the stage wait's sleep: 2 ms)
const SCREEN_SLICE_MS = 10, SCREEN_LIMIT_MS = 2000;   // screen()'s
// The start tasks by their sections' tier (fact section_tiers): the lab's display start and settings stores are steps of
// USTART to USTART3 (the disp_sync init is USTART3's, mark 3_d), the application's start of USTART4, PLAY_MAIN's and the
// other cores' last tasks of USTART5
export const TIERS = ['USTART to USTART3', 'USTART4', 'USTART5'];
const FLASH = 0x50000000;                          // the flash view's base, the chip's offset 0
const phys = (a) => a % 2 ** 29;                   // a cached or an uncached view's address

// The sections whose load has not ended, for the machine's guard (src/machine.mjs stagedGuard): empty until H-LOADPHASE
export const stagedSections = () => ({ gaps: [], message: (g, pc) => `pc ${h8(pc)} runs code of section ${g.n} (${h8(g.start)}..${h8(g.end)}) before the boot has ` +
  `loaded it: CPU 2's USTART_L2 copies the sections one after another while CPU 0 starts, and on the camera these bytes are ` +
  `still stale RAM at this point (--loader native, H-LOADPHASE): test the section's stage first or place the code in an earlier section` });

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
    this.started = null;             // CPU 0's task starts in the phase
    this.t = null;                   // [start, end] in lab ns
    this.staged = env.staged;        // the sections still to load (stagedSections)
    this.waits = [];                 // CPU 0's waits: {tier, what, stages, t0, t1} in lab ns
    this.free = 1;                   // H-LOADHOLD: the last tier whose sections the chip brings
    this.early = [];                 // the stores into a section before its load ended: {n, at}
    this.close = null;               // A-DBGSUP's window, open while the loads run
    // the last section of each tier: the loader copies them in order, so a tier's wait holds for those before it
    const tiers = fact('section_tiers', SECTION_TIERS_E143);
    this.last = TIERS.map((_, t) => tiers.lastIndexOf(t) + 1);
    if (this.last.some((n, t) => n <= (this.last[t - 1] ?? 0)) || this.last.at(-1) !== this.plan.length) throw new ValueError(`--loader native: the start tasks' sections ${JSON.stringify(tiers)}, not the ${this.plan.length} sections in ${TIERS.length} tiers`);
  }
  // core 2's further stops (cpu2.mjs stops)
  stops(cpu2) {
    const { tail } = loaderTail(this.s.lab.image, USTART_L2, CREQ);
    return [[runtime(tail), ['H-LOADTAIL', (api) => {
      this.tail = this.s.lab.lab_time();
      cpu2.note('skip', `H-LOADTAIL: ${h8(tail)} (from ${h8(disasm(api.R[11]))})`);
      return cpu2.finish(api);
    }]]];
  }
  tables() { return fact('ctors', CTORS_E143).map(([t, n]) => Array.from({ length: n }, (_, i) => disasm(this.word(t + 4 * i)))); }
  word(a) { const b = this.s.lab.image, o = a - IMAGE_BASE; return (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0; }
  // in the lab's display start (menu.mjs kernel_display), where run_static_ctors runs otherwise: the loads begin, and
  // CPU 0 waits for the display start's own tier
  run() {
    const s = this.s, lab = s.lab, sim = lab.sim, stage = lab.stage_word();
    for (const a of [stage, this.copied]) if (sim.u32(a) !== 0) throw new FirmwareError(`H-LOADPHASE: (${h8(a)}) = ${h8(sim.u32(a))} before the loads`);
    for (const { n, start, end } of this.plan) {
      const ram = sim.read(start, end - start), at = start - IMAGE_BASE;
      for (let i = 0; i < ram.length; i++) if (ram[i] !== lab.image[at + i]) throw new FirmwareError(`H-LOADPHASE: section ${n}'s byte ${h8(start + i)} was written before its load`);
      sim.write(start, ram.fill(POISON));
    }
    this.staged.gaps.push(...this.plan.map(({ n, start, end }) => ({ n, start, end, lo: start, hi: end })));
    const snor = sim.m.devices.snor;
    if (snor) {
      snor.onEnd = (r) => this.arrived(r);
      if (s.opts.mutant !== 'loader-all') snor.held = (r) => this.plan.findIndex((x) => phys(r.ram) >= phys(x.start) && phys(r.ram) < phys(x.end)) >= this.last[this.free];
    }
    this.cpu0 = this.tables().slice(0, -1).flat();
    for (const fn of this.cpu0) {
      if (lab.hooks.has(runtime(fn))) throw new FirmwareError(`H-LOADPHASE: the constructor ${h8(fn)} is hooked`);
      lab.observe(fn, () => this.ctors.push([h8(fn), lab.lab_time()]), 'obs-ctor');
    }
    lab.boot_time();
    s.ipi_bring_up();
    this.t = [lab.lab_time(), null];
    s.cpu2_core();
    s.cpu1_core();
    this.close = s.cpu1.open_dbgsup();
    this.started = lab.lt.started.splice(1);       // the display start's own list (menu.mjs check_init) begins after these
    this.reach(s.opts.mutant === 'loader-all' ? TIERS.length - 1 : 0, 'the display start');
  }
  // a read's end, its bytes not yet written: what CPU 0 or another core stored in its range since the fill is lost
  arrived(r) {
    const g = this.staged.gaps.find((x) => phys(r.ram) >= phys(x.lo) && phys(r.ram) < phys(x.hi));
    if (!g) return;
    const k = this.s.lab.sim.m.dbgRead(r.ram, r.len).findIndex((b) => b !== POISON);
    if (k >= 0) this.early.push({ n: g.n, at: g.lo + k });
    g.lo += r.len;
    if (g.lo >= g.hi) this.staged.gaps.splice(this.staged.gaps.indexOf(g), 1);
  }
  // a list of other cores' task starts in the boot's order, [id word, start site, ...], in two: those before USTART5's
  // first (its first stage wait, after its mark), and the rest, which the boot makes with every section loaded
  split(rows) {
    const at = ruleOf(this.s.lab.image, 'sectionOrder', () => sectionOrder(this.s.lab.image)).sites.find((x) => x.task === 5).at;
    const k = rows.findIndex(([, site]) => site >= at);
    return k < 0 ? [rows, []] : [rows.slice(0, k), rows.slice(k)];
  }
  // H-LOADHOLD: CPU 0 comes to the start task before a tier's, beside which the camera's loads of the tier begin
  begin(tier) {
    this.free = Math.max(this.free, tier);
    this.s.lab.sim.m.devices.snor.release();
  }
  // CPU 0 comes to a step of the start tasks of a tier: lab time runs until the stages the tasks wait for are set, and
  // at the last tier until USTART_L2 is at its end, where the loads are checked
  reach(tier, what) {
    if (this.t[1] !== null) return;
    const s = this.s, lab = s.lab, sim = lab.sim, stage = lab.stage_word(), last = tier === TIERS.length - 1;
    const want = 2 ** this.last[tier] - 1, t0 = lab.lab_time();
    while ((sim.u32(stage) & want) !== want || last && this.tail === null) {
      if (lab.lab_time() > this.t[0] + LIMIT_MS * 1e6) {
        const st = s.cpu2.cores.state();
        throw new FirmwareError(`H-LOADPHASE: ${what} (${TIERS[tier]}): after ${LIMIT_MS} ms the stage word ${h8(stage)} = ${h8(sim.u32(stage))}, not ${h8(want)}, the copied mask ${h8(sim.u32(this.copied))}, core 2 at ${h8(disasm(st.pc))}`);
      }
      lab.elapse(SLICE_MS, 'H-LOADPHASE');
      const p = s.cpu2.problem() ?? s.cpu1.problem();
      if (p) throw new FirmwareError(`H-LOADPHASE: ${what}: ${p}`);
    }
    if (this.early.length) throw new FirmwareError(`H-LOADPHASE: ${what}: section ${this.early[0].n}'s byte ${h8(this.early[0].at)} was written before its load, which overwrote it`);
    this.waits.push({ tier, what, stages: this.last[tier], t0, t1: lab.lab_time() });
    if (last) this.finish();
  }
  finish() {
    const lab = this.s.lab;
    this.t[1] = lab.lab_time();
    this.close();
    for (const fn of this.cpu0) lab.hooks.delete(runtime(fn));
    if (this.staged.gaps.length) throw new FirmwareError(`H-LOADPHASE: the sections ${this.staged.gaps.map((g) => g.n)} are not loaded with every stage set`);
    this.check(this.cpu0, 2 ** this.plan.length - 1);
    for (const fn of this.cpu0) lab.ctor_results.push({ module: null, index: null, fn: h8(fn), status: 'ok', prints: [] });
  }
  // The open's last wait: until the application has left its power-on state, where a key does nothing and the display has
  // no picture yet. The open ends at the end of the shown device's frame. In the default session that is 11 to 17 ms after
  // the start, and the replies due by then take the application to its screen; the waits for the loads move the start
  // against the frame, and on E143 and E147 its end came after 6 and 8 ms, with nothing due yet and the screen another
  // 170 ms away (X). The mutant loader-soon leaves the wait out (test/test_snor.mjs)
  screen() {
    const s = this.s, lab = s.lab, t0 = lab.lab_time();
    if (s.opts.mutant === 'loader-soon') return;
    while (lab.state() === STATE_POWER_ON) {
      if (lab.lab_time() > t0 + SCREEN_LIMIT_MS * 1e6) throw new FirmwareError(`H-LOADPHASE: the application is in its power-on state ${SCREEN_LIMIT_MS} ms after its start`);
      s.idle_slice(lab.lab_time() + SCREEN_SLICE_MS * 1e6);
    }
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
