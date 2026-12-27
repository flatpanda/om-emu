// CPU 3's face detector tasks FACE_FD and FACE_MAIN natively (E143 with CPU 3 native; docs/hle-gaps/4.6.md 4.6.30; D
// unless tagged). Every place is read by the rule src/fw/facts.mjs faceTasks, whose comment has E143's addresses. They
// are not written here on purpose: the port would look for them on every body, and a literal of these starts moves the
// places it finds for SDET's (X, E147).
// TAKE asks both synchronously. FACE_MAIN takes FACE_EXEC: command 1 when a face mode comes on and 2 when it goes off
// (TAKE_FUNC), which it hands on to FACE_FD. FACE_FD takes its own queue: from FACE_MAIN those two; from TAKE 15 at S1
// and S2, or 16 with a face mode on, and 10 and 9 at S2. Both reply {u16 status, token, word 3}. The detection itself
// starts when FACE_FD is given an image through its ring, which only the live view's frame path does; the lab runs no
// frame there, so these commands reach no engine (X).
//   H-CPU3FACE  at the end of core 3's bring-up: the detector's boot step (USTART_L's, mark FDS), natively on CPU 0:
//               IRQ 287's attach, and the bind of FACE_FD's queue to its flag, without which a message there wakes
//               nobody (X: S1 then waits for command 15's reply for good); then the two task starts of USTART3 as
//               cpu3.mjs start_task makes them. The init the boot runs between them (FACE_EXEC's bind, IRQ 286) is
//               H-CPU2TASKS's for SDET, run before
//   S-FACEDICT  that step's two reads of the detector's dictionary (resource 0x800b, items 1 and 0), skipped: only the
//               engines read it (I), and the first is larger than the NAND extract's records
//   the engines 0x99600000 and 0x99a00000 are refused by name (src/dev/faceeng.mjs), never answered
// E146 and E147 have neither task (X, the rule: their blocks start none and hold none of the names), so nothing is done
// there. The mutant no-cpu3face leaves all of it out: S-TAKEREQ then answers FACE_FD and refuses FACE_EXEC, as before.
import { faceTasks } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { runtime } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { NativeKernel } from './kernel.mjs';
import { startsFor } from './cpu1.mjs';
import { FaceEngines } from '../dev/faceeng.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const CORE = 3, INIT_LIMIT = 200000;
// the block's face tasks, read once per block
const facts = new WeakMap();
const factsFor = (img) => { if (!facts.has(img)) facts.set(img, ruleOf(img, 'faceTasks', () => faceTasks(img, startsFor(img)))); return facts.get(img); };

export class FaceLab {
  constructor(cpu3) {
    this.c3 = cpu3; this.lab = cpu3.lab;
    this.f = cpu3.s.opts.mutant === 'no-cpu3face' ? null : factsFor(this.lab.image);
    this.entries = new Map();          // the two tasks' entries -> name, for core 3's guard
    this.queues = new Map();           // their queues' ids -> name, once the tasks run
    this.loads = [];                   // S-FACEDICT: [resource, item, destination]
    this.engines = null;
  }
  // H-CPU3FACE
  start() {
    const { f, lab, c3 } = this;
    if (!f) return;
    const id = (word) => { const b = lab.sim.read(word, 2); return b[0] | b[1] << 8; }, k3 = new NativeKernel(lab, CORE);
    const rows = [[f.fd, 'FACE_FD'], [f.main, 'FACE_MAIN']].map(([s, name]) => [s.word, s.site, k3.entry(id(s.word)), name]);
    for (const [, , entry, name] of rows) this.entries.set(entry, name);
    this.engines = new FaceEngines(lab.sim.m);
    c3.cores.faultNote = (a) => this.engines.at(a);                      // the engine's name in a core's stop
    for (const at of f.loads) lab.hook(at, (h, r) => { this.loads.push([r.d0 & 0xFFFF, r.d1 & 0xFFFF, r.a0 >>> 0]); h.skip_call(r); }, 'S-FACEDICT');
    lab.call(f.init, null, null, null, INIT_LIMIT);
    if (this.loads.length !== f.loads.length) throw new FirmwareError(`H-CPU3FACE: the step ${h8(f.init)} made ${this.loads.length} dictionary reads, not ${f.loads.length}`);
    c3.note('init', `H-CPU3FACE: the face detector's step ${h8(f.init)} (the call at ${h8(f.call)}) on CPU 0, S-FACEDICT: items ${this.loads.map(([, item]) => item).join(' and ')} not read`);
    for (const row of rows) c3.start_task(row, 'H-CPU3FACE');
    this.queues.set(id(f.queues.exec), 'FACE_EXEC').set(id(f.queues.fd), 'FACE_FD');
  }
}
