// The C3D driver run natively (--c3d model; E137, E144 and E148; docs/hle-gaps/4.12.md 4.12.2): the firmware's own
// four tasks, its OpenVG library and the library's render manager draw a screen, and the C3D core's model
// (src/dev/c3d.mjs, docs/c3d-spec.md) runs the command lists they build. The lab's stand-ins on the same three bodies,
// S-C3D and S-C3DREQ (src/lab/c3d.mjs), are off in such a session. Off by default: without it nothing here runs.
//
//   H-C3DBOOT  what the boot does for the driver and the lab's start does not: its module inits, then "C3D" and
//               "C3D_EXE_BRIDGE" on CPU 0 and "C3D_EXE" and "C3D_UPDATE" on CPU 1, each through OlyTaSt from the lab
//               task as the boot starts them (src/fw/facts-c3d.mjs c3dStart), in the boot's order among themselves and not
//               against its other stages. CPU 1 is native here (H-CPU1ALONE), so a
//               task runs on its own CPU with its own id, stack and queue, a request crosses by the firmware's own
//               link, and the core's IRQs 159..161 are taken where the driver attaches them. C3D_EXE's init creates
//               the library's DMP_RD_MGR. The lab lets core 1's kernel start these three tasks and CPUCONN's proxy
//               for CPU 0, by their entries; any other still parks it. S-MODACK leaves the C3D queue's requests to C3D
//               and the driver's own synchronous sends to C3D_EXE to it (own_send). A screen whose lists the core's
//               model refuses stops the session with the model's reason (cpu1.mjs problem)
//   S-C3DSHEET  the drawing's pictures. The resource tables are loaded by the boot's own loader, run on CPU 0
//               (resLoaderEntry), and a picture is read by the firmware's resource reader in C3D_EXE, on CPU 1. Both
//               end in the flash access (fact storage nand.access), whose reads are answered on either core from the
//               update's blocks as the camera's flash holds them (env.nand, src/fw/nand.mjs; the resource block's body
//               from env.resBlock). While the loader runs, its two reads that no update holds (resLoaderOutside: the
//               factory's sound area, and a table, D) are answered as A-C3DERASED. Any other read outside the update stops the
//               loader; after it such a read goes to the layers below on CPU 0, and on CPU 1 stops the session. The
//               time a read takes is not modelled. On a body whose tables H-RESINIT has loaded already (MODELS res_nand:
//               E144 and E148; src/lab/resnand.mjs) the loader is not run again, and CPU 0's reads stay S-RESNAND's: only
//               C3D_EXE's, on CPU 1, are answered here
//   A-C3DERASED  what those two places hold on a camera is not known: erased flash, 0xff, is assumed (I). The sounds of
//               type 2 then have no table, as in a session without this, and the loader puts its own copy in the
//               other table's place (D)
//
// The resource loader's run, the flash layer on CPU 0 (flash, serve_flash) and the start's steps and checks are adapted
// from emu/src/lab/c3dtasks.mjs of xulfr's fork (xulfr/om-emu, main at 45867e50), which runs the CPU 1 tasks on CPU 0
// and replaces the OpenVG library in software. The flash stop on CPU 1 is an extension of that layer.
import { A, fact, MODEL } from '../fw/model.mjs';
import { STORAGE_E143 } from '../fw/facts-const.mjs';
import { boardKnows } from '../fw/board.mjs';
import { c3dStart, c3dExeQueue, resLoaderEntry, resLoaderOutside } from '../fw/facts-c3d.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { withBody } from '../fw/nand.mjs';
import { loadAddress } from './resources.mjs';
import { runtime, where } from './hle.mjs';
import { NativeKernel } from './kernel.mjs';
import { CPU1_ALONE } from './cpu1.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { show } from '../util/show.mjs';

const OLY_TA_ST = A(0x5002C546), CONN_PROXY0 = A(0x5002CF2D);     // CPUCONN's proxy on CPU 1 for a call from CPU 0
const DORMANT = 0x10, WAITING = 4, CPU1 = 1, CPUS = [0, 0, 1, 1]; // the CPU of each of c3dStart's tasks
// the access's operation at every read of the three bodies' runs (X). The resource reader has no other on E144 and E148
// (D); E137's passes on its caller's and knows 0x102 too (D), never seen. The readers' addresses: docs/hle-gaps/4.12.md
const READ_OP = 0x101;
const START_FRAME = [0x00, 0x04], CALL_LIMIT = 400000, LOADER_LIMIT = 2000000;

// why a session does not take --c3d c3d with --cpu1 cpu1, or null (play.mjs PlaySession; host/playcli.mjs, before its
// server starts)
export function c3dRefusal(c3d, cpu1) {
  if (!['stand-in', 'model'].includes(c3d)) return `c3d ${show(c3d)}: stand-in or model`;
  if (c3d === 'stand-in') return null;
  if (!boardKnows('c3d') || !CPU1_ALONE.includes(MODEL)) return `--c3d model: ${MODEL}'s C3D core is not modelled (E137, E144 and E148 only, src/dev/c3d.mjs)`;
  return (cpu1 ?? 'auto') === 'stand-in' ? '--c3d model: two of the C3D tasks are CPU 1\'s (--cpu1 native, or auto)' : null;
}
// a rule of facts-c3d.mjs, its refusal (a plain Error) as the lab's own
export function placed(rule) {
  try { return rule(); } catch (e) { throw e.constructor === Error ? new FirmwareError(`--c3d model: ${e.message}`) : e; }
}

export class C3dNative {
  // session: the PlaySession, CPU 1 booted, before its application starts
  constructor(session) {
    this.s = session; this.lab = session.lab;
    const img = this.lab.image, kept = (key, rule) => placed(() => ruleOf(img, key, rule));
    this.f = kept(`c3dStart ${OLY_TA_ST}`, () => c3dStart(img, OLY_TA_ST));
    if (!this.f) throw new FirmwareError('--c3d model: the block starts no "C3D"');
    this.queue = fact('api.queues', null)?.C3D ?? null;
    if (this.queue === null) throw new FirmwareError('--c3d model: the application\'s API names no C3D queue');
    this.exe_queue = kept(`c3dExeQueue ${this.queue}`, () => c3dExeQueue(img, this.queue));   // C3D_EXE's
    this.access = fact('storage', STORAGE_E143).nand;
    const load = loadAddress(session.env.resBlock);
    this.loader = kept(`resLoaderEntry ${load}`, () => resLoaderEntry(img, load));
    this.outside = kept(`resLoaderOutside ${this.loader}`, () => resLoaderOutside(img, this.loader));
    this.nand = withBody(session.env.nand, load, session.env.resBlock);
    this.loading = false;
    this.reads = [0, 0]; this.erased = [];        // S-C3DSHEET: the reads answered, by CPU, and those of erased flash [address, bytes]
    this.started = [];                            // [id, name]
    this.own = [];                                // the ids of those on CPU 0
    this.sends = {};                              // their synchronous sends that ran natively: {queue and command: count}
  }
  bring_up() {
    const { s, lab, f } = this, cpu1 = s.cpu1, mutant = s.opts.mutant;
    this.serve_flash();
    if (mutant !== 'no-c3dsheet' && !s.resnand) { // the control: the tables stay empty and no picture is read (play.mjs leaves H-RESINIT out too)
      this.loading = true;
      try { lab.step(`S-C3DSHEET the resource loader ${h8(this.loader)}`, () => lab.call(this.loader, null, null, null, LOADER_LIMIT)); } finally { this.loading = false; }
      this.check('the resource loader');
    }
    if (mutant === 'no-c3dstart') return;         // the control: nothing takes the queue's requests
    const kernels = [new NativeKernel(lab, 0), new NativeKernel(lab, CPU1)];
    cpu1.on_demand.set(CONN_PROXY0, 'CPUCONN proxy (CPU 0)');
    cpu1.on_demand.set(f.manager, 'DMP_RD_MGR');
    const tasks = f.tasks.map(({ name, word }, i) => {
      const b = lab.sim.read(word, 2), id = b[0] | b[1] << 8, core = CPUS[i], entry = kernels[core].entry(id);
      if (((id >> 12) & 3) !== core || !entry || kernels[core].state(id) !== DORMANT) throw new FirmwareError(`H-C3DBOOT: ${name}'s task 0x${id.toString(16)} is not a dormant one of CPU ${core}`);
      if (core) cpu1.on_demand.set(entry, name); else lab.lt.allow.add(entry);
      return { name, id, core };
    });
    for (const init of f.inits) {
      lab.step(`H-C3DBOOT the init ${h8(init)}`, () => lab.call(init, null, null, START_FRAME, CALL_LIMIT));
      this.check(`the init ${h8(init)}`);
    }
    for (const { name, id, core } of tasks) {
      const r = lab.call(OLY_TA_ST, { d0: id }, null, null, CALL_LIMIT);
      if ((r.d0 | 0) !== 0) throw new FirmwareError(`H-C3DBOOT: OlyTaSt(0x${id.toString(16)}) of ${name} = ${r.d0 | 0}`);
      this.check(name);
      if ((kernels[core].state(id) & 0xF) !== WAITING) throw new FirmwareError(`H-C3DBOOT: ${name} (0x${id.toString(16)}) is ${kernels[core].state(id)} after its start, not waiting`);
      this.started.push([`0x${id.toString(16)}`, name]);
      if (!core) this.own.push(id);
    }
  }
  check(what) {
    this.s.settle(`H-C3DBOOT ${what}`);
    const p = this.s.cpu1.problem();
    if (p) throw new FirmwareError(`H-C3DBOOT: ${what}: ${p}`);
  }
  // whether the synchronous send CPU 0 is at (command cmd to queue q) is one of the driver's own tasks' (camapp.mjs, in
  // whose answer's place it runs natively). Only to C3D_EXE, whose receiver is there: C3D's command 2, the drawing's end,
  // is the one seen (X). Any other queue but C3D's own (camapp.mjs takes that first) is refused by name.
  // The control no-c3dend leaves it to the lab's answer: the drawing's memory is then never given back
  own_send(q, cmd) {
    const lt = this.s.lab.lt;
    if (this.s.opts.mutant === 'no-c3dend' || lt?.tid == null || !this.own.some((id) => lt.tcb(id) === lt.current())) return false;
    const key = `0x${q.toString(16)} command ${cmd}`;
    if (q !== this.exe_queue) throw new FirmwareError(`H-C3DBOOT: a synchronous send of the C3D driver's to queue ${key}: only C3D_EXE's, 0x${this.exe_queue.toString(16)}, is known`);
    this.sends[key] = (this.sends[key] ?? 0) + 1;
    return true;
  }
  // S-C3DSHEET: the bytes a flash read finds, or null for another operation or where the update has none there
  flash(at, n, op) {
    if (op >>> 0 !== READ_OP) return null;          // any other operation is not this layer's, and is refused by name below it
    if (n === 0) return new Uint8Array(0);        // the loader's read of an index this body has none of (E137, D)
    const b = this.nand.read(at, n);
    if (b || !this.loading) return b;
    if (!this.outside.some((o) => o.at === at && o.n === n)) throw new FirmwareError(`S-C3DSHEET: the resource loader reads ${n} bytes at ${h8(at)}, which the update does not hold and is not one of the two reads known to find nothing (${this.outside.map((o) => `${o.n} at ${h8(o.at)}`).join(', ')})`);
    this.erased.push([h8(at), n]);                // A-C3DERASED
    return new Uint8Array(n).fill(0xFF);
  }
  serve_flash() {
    const { lab } = this, { access } = this.access, sim = lab.sim;
    const layer = (prev) => (h, r) => {
      const b = this.flash(r.a1 >>> 0, r.d0 >>> 0, r.d1 >>> 0);
      if (b === null) return prev(h, r);
      sim.write(r.a0 >>> 0, b);
      this.reads[0] += 1;
      return h.finish(r, { d0: 0 });
    };
    if (this.s.resnand) { /* S-RESNAND answers CPU 0 */ }
    else if (lab.hooks.has(runtime(access))) lab.wrap(access, layer, 'S-FSNAND, S-C3DSHEET');
    else lab.hook(access, layer((h, r) => { throw new FirmwareError(`S-C3DSHEET: flash access 0x${(r.d1 >>> 0).toString(16)} of ${r.d0 >>> 0} bytes at ${h8(r.a1)} from ${where(r.mdr)}`); }), 'S-C3DSHEET');
    const cpu1 = this.s.cpu1;
    cpu1.add_stop(runtime(access), (api) => {
      const at = api.R[5] >>> 0, n = api.R[0] >>> 0, op = api.R[1] >>> 0, b = this.flash(at, n, op);
      if (b === null) return api.park(`S-C3DSHEET: flash access 0x${op.toString(16)} of ${n} bytes at ${h8(at)} from ${where(api.R[11] >>> 0)}: ${op === READ_OP ? 'not in the update' : `only its read 0x${READ_OP.toString(16)} is answered`}`);
      api.write(api.R[4] >>> 0, b);
      this.reads[CPU1] += 1;
      return cpu1.finish(api, 0);
    });
  }
  status() { return { tasks: this.started, queue: this.queue, flash_reads: this.reads.slice(), erased: this.erased.slice(), sends: { ...this.sends } }; }
}
