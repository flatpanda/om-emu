// CPU 3's face detector tasks FACE_FD and FACE_MAIN natively (E143 with CPU 3 native; docs/hle-gaps/4.6.md 4.6.30; D
// unless tagged). Every place is read by the rule src/fw/facts.mjs faceTasks, whose comment has E143's addresses. They
// are not written here on purpose: the port would look for them on every body, and a literal of these starts moves the
// places it finds for SDET's (X, E147).
// TAKE asks both synchronously. FACE_MAIN takes FACE_EXEC: command 1 when a face mode comes on and 2 when it goes off
// (TAKE_FUNC), which it hands on to FACE_FD. FACE_FD takes its own queue: from FACE_MAIN those two; from TAKE 15 at S1
// and S2, or 16 with a face mode on, and 10 and 9 at S2. Both reply {u16 status, token, word 3}. The detection itself
// runs when FACE_FD is given an image through its ring, which only the live view's frame path does; the lab runs no
// frame there, so S-TAKEFACE gives it.
//   H-CPU3FACE  at the end of core 3's bring-up: the detector's boot step (USTART_L's, mark FDS), natively on CPU 0:
//               IRQ 287's attach, and the bind of FACE_FD's queue to its flag, without which a message there wakes
//               nobody (X: S1 then waits for command 15's reply for good); then the two task starts of USTART3 as
//               cpu3.mjs start_task makes them. The init the boot runs between them (FACE_EXEC's bind, IRQ 286) is
//               H-CPU2TASKS's for SDET, run before
//   S-FACEDICT  that step's two reads of the detector's dictionary (resource 0x800b, items 1 and 0), skipped: only the
//               engines read it (I), and the first is larger than the NAND extract's records
//   S-TAKEFACE  (docs/hle-gaps/4.6.md 4.6.37) with a face mode on and S-SCENE's live view shown, one image a scene step
//               (OFFER_NS) through the firmware's own entry for it, on CPU 0, as TAKE_MOV's frame step gives one: its
//               record of 48 bytes with S-TAKEMDET's buffer (no memory behind it: nothing reads its pixels), 640 x 480,
//               no zoom and DISP_FRAME's aspect code; the rest 0. Not while a run of the engines is under way, so that
//               images do not pile up
//   S-FACEENG   the two engines (src/dev/faceeng.mjs), which find what is in S-SCENE's scene: the faces of its people
//               (scenesubjects.mjs), each with its two eyes, where the live view shows them. From those records on it is
//               the firmware: FACE_FD's list and its choice of a main face, FACE_MAIN, DISP_FRAME's frame on the face,
//               and at S1 the AF library's choice of the eye or the face as its target, with its own frame there (X)
// The AF itself is not run (take.mjs S-FCSREQ), so where the AF library chose a face or an eye the lab focuses on that
// person instead of on the scene's AF point (aim). The mutants: face-none, the engines find nobody; face-noaim, the lab
// focuses on the AF point all the same.
// E146 and E147 have neither task (X, the rule: their blocks start none and hold none of the names), so nothing is done
// there: their subject network finds people, at its kind HUMAN (mdet.mjs PART). The mutant no-cpu3face leaves all of it out: S-TAKEREQ then answers FACE_FD and refuses FACE_EXEC, as before.
import { faceTasks } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { runtime } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { NativeKernel } from './kernel.mjs';
import { startsFor } from './cpu1.mjs';
import { FaceEngines } from '../dev/faceeng.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { pack } from '../util/bytes.mjs';
import * as SC from './scene.mjs';
import { YC_ID, YC_AT, YC_W, YC_H, NO_ZOOM, OFFER_NS, ycAnswers } from './mdet.mjs';

const CORE = 3, INIT_LIMIT = 200000, OFFER_LIMIT = 200000;
// the kinds of target in the AF library's area (its first byte) that are FACE_FD's: 3 the face, 5 the eye (D: the
// setters of the area, from the library's copies of FACE_FD's face and of its eye); x and y at +16 and +20 in the 640 x
// 480 frame
const AIMED = new Map([[3, 'face'], [5, 'eye']]), AREA_X = 16, AREA_Y = 20;
// what S-FACEENG says of a face it finds (I: high enough for the firmware to take it; upright, not turned aside)
const SURE = 9, EYE_SURE = 999, UPRIGHT = new Set([0, 4]);
// the smallest width, in pixels of the frame, of a face S-FACEENG finds (A: below it the frame has no face at all; the
// camera's detector stops at some larger one, which is not known)
const FACE_MIN = 1;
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
    this.offers = 0; this.step = null; // S-TAKEFACE: the images given, the scene step of the last one
    this.seen = [];                    // S-FACEENG: the faces of the last one, {x, y, size, eyes, depth_m}, in its frame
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
    const none = c3.s.opts.mutant === 'face-none';
    this.engines.source = { faces: (turn) => (none ? [] : this.faces(turn)), eyes: (face) => this.eyes(face) };
  }
  // S-TAKEFACE, from the camera application's tick
  tick() {
    const { lab, f } = this, ca = this.c3.s.camapp;
    if (!this.engines || !f.offer || !ca?.mdet || !ca.started) return;
    if (lab.sim.read(f.offer.mode, 1)[0] !== 1 || !ca.subject.live()) { this.step = null; this.seen = []; return; }
    const step = Math.floor(lab.lab_time() / OFFER_NS);
    if (step === this.step || this.engines.busy()) return;
    this.step = step;
    ycAnswers(this.c3.s, ca.mdet.f.yc);
    const { aspect, height, place } = ca.subject.placer();
    this.see(height, place);
    this.offers += 1;
    lab.call(f.offer.entry, { a0: lab.alloc(pack('<IHHIHHIHHHHIHHIII', YC_AT, YC_W, YC_H, 0, YC_W, YC_H, 0, 0, aspect, NO_ZOOM, 0, 0, YC_ID, 0, 0, 0, 0), 4) }, null, null, OFFER_LIMIT);
    this.c3.s.settle('S-TAKEFACE');
  }
  // the scene's people in the detector's frame (whole numbers), kept for aim: those whose face reaches out of it (I) or
  // is smaller than FACE_MIN left out
  see(height, place) {
    const s = this.c3.s, D = 0.002, out = [];
    const spot = ([u, v]) => { const b = place([u - D, v - D, u + D, v + D]); return b && [(b[0] + b[2]) >> 1, (b[1] + b[3]) >> 1]; };
    for (const { middle, size, eyes, depth_m } of SC.facesAt(s.scene, s.scene_step().t, height)) {
      const [at, from, to] = [0, -0.5, 0.5].map((k) => spot(middle.map((c, i) => c + k * size[i]))), points = eyes.map((e) => e.map(spot));
      if (!(at && from && to && points.flat().every((p) => p))) continue;
      const w = to[0] - from[0];
      if (w < FACE_MIN) continue;
      out.push({ x: at[0], y: at[1], size: w, eyes: points, depth_m });
    }
    this.seen = out;
  }
  // S-FACEENG's source: the first engine is asked for one turn of the head at a time or for all of them, the second for
  // the eyes of a face it is given
  faces(turn) { return UPRIGHT.has(turn) ? this.seen.map(({ x, y, size }) => ({ x, y, size, confidence: SURE, roll: 0, pose: 0 })) : []; }
  eyes({ x, y }) {
    const face = this.seen.find((q) => Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) < q.size / 2);
    return face ? { eyes: face.eyes, confidence: [EYE_SURE, EYE_SURE], yaw: 0 } : null;
  }
  // the person the AF library aims at, {what: 'face' or 'eye', depth_m}, or null where its target is none of FACE_FD's
  aim() {
    const s = this.c3.s;
    if (!this.engines || !this.seen.length || s.opts.mutant === 'face-noaim') return null;
    const area = s.camapp?.take?.fcs_area?.() ?? 0, what = area ? AIMED.get(this.lab.sim.read(area, 1)[0]) : null;
    if (!what) return null;
    const [x, y] = [AREA_X, AREA_Y].map((o) => this.lab.sim.u32(area + o) >>> 0), off = (q) => Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) / q.size;
    const face = [...this.seen].sort((a, b) => off(a) - off(b))[0];
    return off(face) < 1 ? { what, depth_m: face.depth_m } : null;
  }
}
