// The image engine's request path with CPU 1 native (E143, E146, E147; src/dev/dspeng.mjs S-DSPENG;
// docs/hle-gaps/4.6.md 4.6.26, addresses E143's).
// What asks for it (D, X): at S2 of a sequential or a bracket the AF module on CPU 0 (0x5091405e) posts an AF record
// to CPU 1 (0x5090fe35), whose task FCS_IP_2NDCPU_SUB builds the parameters (0x50946e3c) and submits DSP job 1
// (0x504262f0 at 0x50947252) with the completion 0x5094748f. The task DSP1 starts the engine (0x5042746d), its
// interrupt handler (0x5042690d) calls the completion, and CPU 1 posts the AF module's callback 0x50914000 back to
// CPU 0. All of that is the firmware's own and runs; the lab adds:
//   H-DSPINIT   the DSP service's init 0x5042615c, which USTART_L calls at 0x5002423d and the lab's boot does not
//               (IRQs 307..309 attached at level 4 on CPUs 0..3, the engine's init 0x504273f4), run natively on CPU 0
//               before the session's first AF record is posted or its first job 2, 8, 9 or 19 asked for, once. The camera
//               runs it at boot; it is held back to here so that a session with no such request keeps its boot
//   S-DSPLOAD   the init's three loads of a job's program from the NAND resource block 0x8007 (jobs 0, 1 and 10: its
//               calls of 0x501a921f), skipped: nothing runs the programs. So are those of the jobs 2, 8, 9, 18 and 19,
//               which their own functions load at the first call (src/fw/facts-system.mjs dspJob2, dspJob8, dspJob9,
//               dspJob18, dspJob19)
//   S-DSPENG    job 1's run, which ends with no output (src/dev/dspeng.mjs). Its program is the AF second stage's: 41
//               output maps in CPU 1's AF buffer, cleared to 0 at the task's start (0x50947814), whose only readers are
//               FCS_IP_2's AF functions (through 0x509478fa, D), so the AF sees a stage that found no point (its test is
//               a flag of 1, 0x509522e4) and no picture's data depends on it (I). Only that program and those of the
//               jobs 2, 8, 9, 18 and 19 are allowed: another job's go is refused by the unit
//   S-HIRESCOMP job 8's output, the composed frame of a High Res Shot on a tripod (hirescomp.mjs, rec.mjs tripod_job)
//   S-NDSUM     job 9's output (docs/hle-gaps/4.3.md 4.3.100): the picture ISEQ_MAIN makes of Live ND's 2 to 64 frames
//               (128 on E146) in one Bayer buffer. Its setter writes the channel's window (ndWindow): the frames' addresses
//               and black levels, the target's address and black level, the size, the number of frames, the channel and
//               two words of clip levels. The driver asks for two channels, whose windows differ in the channel's number
//               alone: the program shares the work out by it (I). The lab writes the whole target once, at channel 0's
//               end; ISEQ_MAIN goes on after both ends. The unit takes no memory: the frames' values come from the lab's
//               scenes (camapp.mjs takepic_nd_sum), since a series is larger than the lab's DRAM
//   A-NDSUM-1   (I) what the program computes, which is not read: the mean of the frames at each pixel, rounded to the
//               nearest value, a half up. Eight frames of 1/125 s then have the brightness of one, as an exposure of
//               1/15 s behind an ND8 filter has. The clip levels are not applied; frames of a black level other than
//               the target's are refused by name, as what is done with the difference is not known
//   S-GNDSUM    jobs 19 and 18, Live GND's composition on E146 and E147 (gndsum.mjs; docs/hle-gaps/4.3.md 4.3.106)
//   S-LIVECOMP  job 2's output (docs/hle-gaps/4.3.md 4.3.107): LIVE COMP's picture so far. The image library's 0x504902e8 asks
//               for it with the frame before, the new frame and the picture so far (none at the first merge), and waits 1000
//               ms at most. The setter 0x50426d2d writes the window (mergeWindow): for each of the four Bayer buffers its
//               address and that of a second buffer of 0x2ff80 bytes, the size, and the two frames' black levels in 12 bits.
//               After the end 0x50426e28 reads four black levels of the picture from the window. The lab reads the three
//               frames from the memory and writes the target and the four levels; the second buffers are not written, as
//               what the program keeps there is not known (?)
//   A-LIVECOMP-1  (I) what the program computes, which is not read: at each pixel the brightest value of the two frames and
//               the picture so far, as Live Composite is described. The levels it leaves are the frames' own in 14 bits, since
//               TAKE stores them as the shot's (0x503a80a0). Frames of different black levels are refused by name
import { A } from '../fw/model.mjs';
import { dspJob2, dspJob9, dspJob18, dspJob19, composedPass } from '../fw/facts-system.mjs';
import { brightestRaw } from './rawscene.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { runtime, disasm } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { GND_COMP, GND_BLEND, GAIN_ONE, compWindow, blendWindow } from './gndsum.mjs';
import { FRAME, passRecord, PASS_BLACK_OUT } from './hirescomp.mjs';
import { packRegs } from './sim.mjs';
import { TASK_STACKS, TASK_CALLERS } from './display.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { i32 } from '../util/bytes.mjs';

// the init (its size to its last retf, D) and the resource read it calls; the AF record's post on CPU 0; the driver's
// table of the jobs' setters (run-time pointers by job), and the AF second stage's job
const DPS_INIT = A(0x5042615C), DPS_INIT_SIZE = 0x159, RES_READ = A(0x501A921F), LOADS = 3;
const AF_POST = A(0x5090FE35), JOB_SETTERS = A(0x60625E48), AF_JOB = 1;
const SETTER_MAX = 0x60, INIT_LIMIT = 200000;
// Live ND's job; the setters' table's entries that are read (jobs 0 to 23, each a function's address on E143, E146 and E147,
// one of a job that is not there the same for all; X), as a setter's code ends where the next begins, and the most bytes of
// one; and the driver's status without memory for a request, which the mutant ndsum-refused answers
const ND_JOB = 9, SETTERS = 24, SETTER_SPAN = 0x400, NO_PACKET = 41216, ND_KEPT = 4;

// a setter's program: mov imm32,d0; mov d0,(16,an), with mov (n,sp),a0 between them in job 9's (5c n), its one store to
// +0x10 of that form, or null on none or two
export function setterProgram(code) {
  const at = [];
  for (let i = 0; i + 9 <= code.length; i++) {
    const k = i + (code[i + 6] === 0x5C ? 8 : 6);
    if (code[i] === 0xFC && code[i + 1] === 0xCC && code[k] === 0xF8 && (code[k + 1] & 0xFC) === 0x10 && code[k + 2] === 0x10) at.push(i);
  }
  return at.length === 1 ? i32(code, at[0] + 2) >>> 0 : null;
}
// Job 9's window by its setter's code (D): the frames from +0, {address, black, black} of 12 bytes for up to 64 on E143,
// {address, its upper word, black, black} of 16 bytes for up to 128 on E146 and E147; after them, at the one `add HEAD,a2`
// (fa d2), the target in the same form, the bytes of a line, the width, the height, the count, the channel, 2 and two
// words of clip levels. The black words are {even site, odd site} of two rows in 12 bits. null for another form
const ND_FORMS = { 0x300: { entry: 12, black: 4, max: 64 }, 0x800: { entry: 16, black: 8, max: 128 } };
export function ndLayout(code) {
  const at = [];
  for (let i = 0; i + 4 <= code.length; i++) if (code[i] === 0xFA && code[i + 1] === 0xD2) at.push(code[i + 2] | code[i + 3] << 8);
  return at.length === 1 && ND_FORMS[at[0]] ? { head: at[0], ...ND_FORMS[at[0]] } : null;
}
export function ndWindow(window, { head, entry, black, max }) {
  const v = new DataView(window.buffer, window.byteOffset), u = (at) => v.getUint32(at, true), part = (at) => ({ address: u(at), high: black > 4 ? u(at + 4) : 0, black: [u(at + black), u(at + black + 4)] });
  const tail = head + entry, count = u(tail + 12);
  return { target: part(head), line: u(tail), width: u(tail + 4), height: u(tail + 8), count, channel: u(tail + 16), mode: u(tail + 20), clip: [u(tail + 24), u(tail + 28)],
    frames: count <= max ? Array.from({ length: count }, (_, k) => part(k * entry)) : null };
}

// Job 2's window by its setter's code (D, the same on the three bodies): from +0x5e0 the pairs {frame, second buffer} of the
// frame before, the new one, the picture so far and the target; +40 a word of the request, 0 for LIVE COMP; +44 and +48 the
// pixels of a line and those the program works, +52 the lines and the bits a pixel; +56 and +64 the frames' black levels as
// ndWindow's; +72 where the driver reads the target's levels, four halfwords
const COMP_JOB = 2, COMP_AT = 0x5E0, COMP_LEVELS = 0x628, COMP_KEPT = 4;
export function mergeWindow(window) {
  const v = new DataView(window.buffer, window.byteOffset + COMP_AT), u = (at) => v.getUint32(at, true), h = (at) => v.getUint16(at, true);
  return { frames: [u(0), u(8), u(16)], second: [u(4), u(12), u(20), u(28)], target: u(24), mode: u(40), stride: h(44), width: h(46), height: h(52), bits: h(54), black: [[u(56), u(60)], [u(64), u(68)]] };
}

export class DspLab {
  constructor(cpu1) {
    this.lab = cpu1.lab;
    this.opts = cpu1.s.opts;
    this.unit = this.lab.sim.m.devices.dspeng ?? null;
    this.ready = false;                // H-DSPINIT ran
    this.loads = [];                   // S-DSPLOAD: [job, destination]
    this.program = null;               // the AF job's program
    this.nd_source = null;             // S-NDSUM: (job) => the target's bytes (camapp.mjs takepic_nd_sum)
    this.nd_jobs = [];                 // the newest jobs 9 whose channel 0 ended, as ndWindow reads them
    this.nd_other = null;              // the window of the pair's channel that ended first
    this.comp_jobs = [];               // S-LIVECOMP: the newest jobs 2, as mergeWindow reads them
    this.comp_done = null;             // S-LIVECOMP: (job) => told of each (camapp.mjs)
    if (!this.unit) return;
    this.lab.hook(AF_POST, (h, r) => { if (!this.ready) this.init(r); this.lab.passthrough(r); }, 'H-DSPINIT');
    const job = ruleOf(this.lab.image, 'dspJob9', () => dspJob9(this.lab.image));
    if (job) this.nd_hooks(job);
    this.gnd_source = null;            // S-GNDSUM: (job) => the composed frame's bytes (camapp.mjs takepic_nd_sum)
    this.gnd_made = null;              // (address) => ...: the picture's Bayer frame is there (camapp.mjs takepic_nd_start)
    this.gnd_jobs = [];                // the newest compositions {job: job 19's window, passes, blend: job 18's}
    this.gnd_other = null;             // the pair's channel that ended first
    const gnd = ruleOf(this.lab.image, 'dspJob18 dspJob19 composedPass', () => { const r = [dspJob19(this.lab.image), dspJob18(this.lab.image), composedPass(this.lab.image)]; return r.every(Boolean) ? r : null; });
    if (gnd) this.gnd_hooks(...gnd);
    const comp = ruleOf(this.lab.image, 'dspJob2', () => dspJob2(this.lab.image));
    if (comp) this.job(COMP_JOB, comp, "S-LIVECOMP, LIVE COMP's merge", { output: (c, window) => this.comp_output(c, mergeWindow(window)) });
  }
  // A job whose output a stand-in gives (Live ND's 9, S-NDSUM; Live GND's 19 and 18, S-GNDSUM; LIVE COMP's 2,
  // S-LIVECOMP; High Res Shot's 8, S-HIRESCOMP): the driver's own function of it (facts-system.mjs dspJob2, dspJob8,
  // dspJob9, dspJob18, dspJob19: {at, load, program}) runs, and the service, the interrupt and the completion with it. Hooked are its entry, where asked(h, r)
  // comes first (true: it has answered the request itself) and then the service's init if it has not run (H-DSPINIT),
  // and its load of the program (S-DSPLOAD). The unit takes the program with output(channel, window) (ends:
  // src/dev/dspeng.mjs allow). Returns the hooks' addresses
  job(n, { at, load, program }, name, { asked = null, output, ends = true }) {
    const lab = this.lab;
    lab.hook(at, (h, r) => {
      if (asked?.(h, r)) return;
      if (!this.ready) this.init(r);
      const own = setterProgram(this.setter(n));
      if (own !== program) throw new FirmwareError(`${name}: job ${n}'s setter writes ${own === null ? 'no one program' : `the program ${h8(own)}`}, its function loads ${h8(program)}`);
      this.unit.allow(program, `job ${n}, ${name}`, output, ends);
      lab.passthrough(r);
    }, 'H-DSPINIT');
    lab.hook(load, (h, q) => { this.loads.push([q.d1 & 0xFFFF, q.a0 >>> 0]); h.skip_call(q); }, 'S-DSPLOAD');
    return [at, load];
  }
  // the code of job n's setter
  setter(n) {
    const at = Array.from({ length: SETTERS }, (_, k) => this.lab.sim.u32(JOB_SETTERS + 4 * k) >>> 0), next = Math.min(...at.filter((a) => a > at[n]));
    return this.lab.sim.read(at[n], Math.min(next - at[n], SETTER_SPAN));
  }
  // S-NDSUM: job 9 with its output, for the session
  nd_hooks(job) {
    const { mutant } = this.opts;
    let layout = null;
    this.job(ND_JOB, job, "S-NDSUM, the sum of Live ND's frames", {
      asked: (h, r) => {
        if (mutant === 'ndsum-refused') { h.finish(r, { d0: NO_PACKET }); return true; }
        layout ??= ndLayout(this.setter(ND_JOB));
        if (!layout) throw new FirmwareError(`S-NDSUM: job ${ND_JOB}'s setter writes a window of another form`);
        return false;
      },
      output: (c, window) => this.nd_output(c, ndWindow(window, layout), mutant), ends: mutant !== 'ndsum-hang' });
  }
  // S-GNDSUM (gndsum.mjs; docs/hle-gaps/4.3.md 4.3.106): job 19 with its output, then ISEQ_PROC's two passes over the
  // composed frame, a hook of the image library's function `pass` from job 19 to job 18 (REC's own for a High Res Shot,
  // S-HIRESCOMP, hooks the same one while its job runs), then job 18 with its output
  gnd_hooks(comp, blend, pass) {
    const { lab } = this, { mutant } = this.opts, bus = lab.sim.m.devices.bus, bytes = FRAME.stride / 10 * 16 * FRAME.height, u32 = (a) => lab.sim.u32(a >>> 0) >>> 0;
    const no = (n, c, why) => { throw new FirmwareError(`S-GNDSUM: DSP job ${n}${c === null ? '' : ` on channel ${c}`}: ${why} (docs/hle-gaps/4.3.md 4.3.106)`); };
    // what the two jobs' windows have in common: the channels' halves of the rows, and nothing else that differs
    const checked = (n, c, job) => {
      const half = job.rows[0] === 0 ? 0 : 1, key = JSON.stringify({ ...job, rows: 0 }), other = this.gnd_other;
      if (job.pitch !== FRAME.stride || job.width !== FRAME.width || job.rows[0] !== half * FRAME.height / 2 || job.rows[1] !== (half + 1) * FRAME.height / 2 || half !== c) no(n, c, `its window has the rows ${job.rows.join(' to ')} of ${job.width} pixels at the pitch ${job.pitch}: not the form read`);
      if (other && other.c !== c && (other.n !== n || other.key !== key)) no(n, c, "the two channels' windows differ in more than the rows");
      this.gnd_other = other && other.c !== c ? null : { n, c, key };
    };
    this.job(GND_COMP, comp, "S-GNDSUM, the composition of Live GND's frames", {
      asked: (h, r) => {
        if (mutant === 'gndsum-refused') { h.finish(r, { d0: NO_PACKET }); return true; }
        return false;
      },
      output: (c, window) => {
        const job = compWindow(window);
        if (!job.frames || job.count < 1) no(GND_COMP, c, `its window has ${job.count} frames: not the form read`);
        checked(GND_COMP, c, job);
        if (c !== 0) return null;
        if (!this.gnd_source) no(GND_COMP, c, 'the lab has taken no frame for it');
        const made = { job: { ...job, rows: [0, 2 * job.rows[1]] }, passes: [], blend: null };
        this.gnd_jobs.push(made);
        if (this.gnd_jobs.length > ND_KEPT) this.gnd_jobs.shift();
        lab.hook(pass, (h, r) => this.gnd_pass(h, r, made, no), 'S-GNDSUM');
        // (the test's controls: gndsum-flat, the filter's gain 1 on both sides; gndsum-hang, a run without an end)
        return [job.target, this.gnd_source(mutant === 'gndsum-flat' ? { ...made.job, filter: { ...job.filter, gain: GAIN_ONE } } : made.job)];
      }, ends: mutant !== 'gndsum-hang' });
    this.job(GND_BLEND, blend, "S-GNDSUM, Live GND's two frames after the noise reduction", { output: (c, window) => {
      const job = blendWindow(window), made = this.gnd_jobs.at(-1), { filter } = made?.job ?? {};
      checked(GND_BLEND, c, job);
      if (!made || (c === 0 && made.blend) || made.passes.length !== 2 || made.passes.some((p) => ![job.weak, job.strong].includes(p.to)) || job.weak === job.strong) no(GND_BLEND, c, `it blends the frames at ${h8(job.weak)} and ${h8(job.strong)}, the noise reduction's are at ${made?.passes.map((p) => h8(p.to)).join(' and ') || 'none'}`);
      if (['width', 'a', 'b', 'c'].some((k) => job.filter[k] !== filter[k])) no(GND_BLEND, c, `its line ${JSON.stringify(job.filter)} is not the composition's ${JSON.stringify(filter)}`);
      if (c !== 0) return null;
      made.blend = job;
      lab.hooks.delete(runtime(pass));
      const out = new Uint8Array(bytes);
      bus.read(job.weak, out);
      this.gnd_made?.(job.target);
      return [job.target, out];
    } });
    this.gnd_read = { bus, bytes, u32 };
  }
  // A-GNDSUM-2: the image library's pass over the composed frame (the noise reduction, once weak and once strong; r.a0 its
  // record): a copy, its black level the input's, as A-HIRESCOMP-2's
  gnd_pass(h, r, made, no) {
    const { bus, bytes, u32 } = this.gnd_read, sim = this.lab.sim, a = r.a0 >>> 0, P = passRecord(u32, a, [FRAME]), from = made.job.target;
    const why = P.skip ?? (P.from !== from || made.passes.length > 1 ? `the frame at ${h8(P.from)} after ${made.passes.length} passes, not the composed one at ${h8(from)}` : null)
      ?? (bus.span(P.to, bytes) && Math.abs(P.to - from) >= bytes ? null : `its output at ${h8(P.to)} lies over the frame or outside the lab's memory`);
    if (why !== null) no(GND_COMP, null, `the image library's pass over its frame with the record ${h8(a)}: ${why}`);
    const part = new Uint8Array(0x100000);
    for (let at = 0; at < bytes; at += part.length) { const b = part.subarray(0, Math.min(part.length, bytes - at)); bus.read(from + at, b); bus.write(P.to + at, b); }
    sim.write(a + PASS_BLACK_OUT, new Uint8Array(new Uint16Array(4).fill(P.black).buffer));
    made.passes.push(P);
    h.finish(r, { d0: 0 });
  }
  // the end of channel c's run of job 9 (job: ndWindow's): the target's address and bytes at channel 0's, else null
  nd_output(c, job) {
    const no = (why) => { throw new FirmwareError(`S-NDSUM: DSP job ${ND_JOB} on channel ${c}: ${why} (docs/hle-gaps/4.3.md 4.3.100)`); };
    const key = JSON.stringify({ ...job, channel: 0 }), t = job.target;
    if (job.channel !== c || !job.frames || job.count < 1 || job.mode !== 2) no(`its window has the channel ${job.channel}, ${job.count} frames and the word ${job.mode}, want 2: not the form read`);
    if (this.nd_other && this.nd_other.c !== c && this.nd_other.key !== key) no('the two channels\' windows differ in more than the channel');
    this.nd_other = this.nd_other && this.nd_other.c !== c ? null : { c, key };
    if (c !== 0) return null;
    if (t.high) no(`its target ${h8(t.high)}:${h8(t.address)} is past the CPU\'s view of the memory`);
    if (job.frames.some((f) => f.black.join() !== t.black.join())) no(`the frames\' black levels ${job.frames.map((f) => f.black.map(h8).join(' ')).join(', ')} are not the target\'s ${t.black.map(h8).join(' ')}: what the program does with a difference is not read`);
    if (!this.nd_source) no('the lab has taken no frame for it');
    this.nd_jobs.push(job);
    if (this.nd_jobs.length > ND_KEPT) this.nd_jobs.shift();
    return [t.address, this.nd_source(job)];
  }
  // S-LIVECOMP: the end of job 2 on channel c (job: mergeWindow's): the target's address and bytes, and its black levels
  comp_output(c, job) {
    const no = (why) => { throw new FirmwareError(`S-LIVECOMP: DSP job ${COMP_JOB} on channel ${c}: ${why} (docs/hle-gaps/4.3.md 4.3.107)`); };
    const bus = this.lab.sim.m.devices.bus, size = job.stride / 10 * 16 * job.height, from = job.frames.filter(Boolean), level = job.black[0][0] & 0xFFF;
    if (job.mode || job.bits !== 12 || job.stride % 10 || !job.frames[0] || !job.frames[1]) no(`its window ${JSON.stringify(job)} is not the form read`);
    if (job.black.flat().some((v) => v !== (level << 16 | level))) no(`the frames' black levels ${job.black.map((b) => b.map(h8).join(' ')).join(', ')} are not one: what the program does with a difference is not read`);
    const bare = [...from, job.target].find((a) => !bus.span(a, size));
    if (bare !== undefined) no(`the ${size} bytes at ${h8(bare)} are not in the bus's memory`);
    const out = this.opts.mutant === 'livecomp-last' ? from.slice(1, 2) : from;       // (the mutant: the new frame alone, the test's control)
    const bytes = brightestRaw(out.map((a) => { const b = new Uint8Array(size); bus.read(a, b); return b; }));
    this.comp_jobs.push(job);
    if (this.comp_jobs.length > COMP_KEPT) this.comp_jobs.shift();
    this.comp_done?.(job);
    return [job.target, bytes, { at: COMP_LEVELS, bytes: new Uint8Array(new Uint16Array(4).fill(4 * level).buffer) }];
  }
  // H-DSPINIT at the entry of 0x5090fe35 or of job 9's function (r its registers, put back after)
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
