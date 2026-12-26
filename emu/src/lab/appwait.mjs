// A camera application blocked for good, reported by the session (emu/FIDELITY-NOTES.md 8.4). When one of the
// application's tasks waits for an answer that never comes, every later key goes to a message box nobody reads and the
// picture stands still, yet each step ended ok: nothing had failed (E140's P after a move of the mode dial, X: the
// application's event task, which takes the keys, in an endless receive from the data queue 0x5d). On the camera the
// user sees it hang. The session looks at those tasks' waits where the lab's own waits end (kernel.mjs settle and
// elapse_until: every task has run as far as it can). The endless wait each stands in at the shooting screen is for its
// own work, learned at each session's start and not an id written down here; where it starts in the middle of some work
// (E143's event task, X), the first one nearer the top of its stack takes its place, the loop's own receive. An endless
// wait for anything else that is still the same one BOUND_NS of lab time later is reported, and the step fails. Memory
// is read, nothing else: what the firmware and the lab do stays as it was. While the camera sleeps (S-STANDBY,
// src/lab/standby.mjs: E144 and E148 with --sleep on) the event task waits for the standby's answer, up to 300 s: no wait
// counts then.
//
// The task's control block (D, the kernel's block routine; its addresses in test/test_verdicts.mjs): +0x0e the wait's
// kind, +0x12 the object's id, written as the task blocks, +0x18 the saved stack pointer, +0x24 the ticks left of a
// timed wait (0 in an endless one). A wait the task left and took again between two looks counts as one.
import { SVC, TCB_STATE, TCB_SP, disasm_of } from './kernel.mjs';
import { RTOS } from './rtos.mjs';
import { CA_MAIN, HL_MAIN, CA_EVENT_TASK, CA_TASK_ENTRIES } from './camapp.mjs';
import { IMAGE_BASE } from '../fw/model.mjs';
import { callAt } from '../fw/facts-scan.mjs';
import { runtime } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const BOUND_NS = 5e9;
export const WAIT_KINDS = { 1: 'wake-up', 4: 'semaphore', 8: 'event flag', 0x40: 'message box', 0x80: 'mutex', 0x100: 'data queue (send)', 0x200: 'data queue' };
const TCB_WAIT_KIND = 14, TCB_WAIT_ID = 18, TCB_TICKS = 36, WAI = 4, STACK_WORDS = 96, CHAIN = 6;
const NAMES = new Map([[CA_MAIN, 'CA_MAIN'], [HL_MAIN, 'HIGHLEVEL_MAIN'], [CA_EVENT_TASK, 'the event task']]);

export const waitName = (w) => `${WAIT_KINDS[w.kind] ?? `wait object of kind 0x${w.kind.toString(16)}`} 0x${w.id.toString(16)}`;
const same = (a, b) => a.kind === b.kind && a.id === b.id;

export class AppWait {
  // tasks: [{id, name}]; tcb(id) the control block's address, read(address, size) memory, now() the lab time in ns,
  // chain(sp) the return addresses on a stopped task's stack, asleep() whether the camera sleeps
  constructor({ tasks, tcb, read, now, chain = () => [], asleep = () => false }) {
    Object.assign(this, { tcb, read, now, chain, asleep });
    this.tasks = tasks.map((t) => ({ ...t, own: null, since: null }));     // own {kind, id, sp}: learned; since {kind, id, sp, at}
    this.longest = null;             // the longest other wait seen {task, name, kind, id, ns}: the bound's margin (the test)
  }
  // a task's endless wait now, or null (running, ready, a timed wait, none)
  wait(id) {
    const p = this.tcb(id);
    if (!p) return null;
    const b = this.read(p, 40), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if ((v.getUint16(TCB_STATE, true) & 0xf) !== WAI || v.getUint32(TCB_TICKS, true) !== 0) return null;
    return { kind: v.getUint16(TCB_WAIT_KIND, true), id: v.getUint16(TCB_WAIT_ID, true), sp: v.getUint32(TCB_SP, true) };
  }
  look() {
    const at = this.now();
    if (this.asleep()) { for (const t of this.tasks) t.since = null; return; }
    for (const t of this.tasks) {
      const w = this.wait(t.id), s = t.since;
      if (w !== null && (t.own === null || w.sp > t.own.sp)) t.own = w;
      if (w === null || same(w, t.own)) { t.since = null; continue; }
      if (s === null || !same(s, w) || s.sp !== w.sp) t.since = { ...w, at };
      const ns = at - t.since.at;
      if (this.longest === null || ns > this.longest.ns) this.longest = { task: t.id, name: t.name, kind: w.kind, id: w.id, ns };
    }
  }
  _oldest() {
    this.look();
    return this.tasks.filter((t) => t.since !== null).sort((a, b) => a.since.at - b.since.at)[0] ?? null;
  }
  // the task that waits longest for something else than its own work now, however short, or null
  pending() {
    const t = this._oldest();
    return t && { task: t.id, name: t.name, on: waitName(t.since), own: waitName(t.own), since_ns: t.since.at, for_ns: this.now() - t.since.at };
  }
  // ... for the bound or longer: with the return addresses on its stack, innermost first
  blocked(bound = BOUND_NS) {
    const p = this.pending();
    return p === null || p.for_ns < bound ? null : { ...p, return_addresses: this.chain(this.tasks.find((t) => t.id === p.task).since.sp).map(h8) };
  }
}
export const blockedText = (b) => `the camera application is blocked: ${b.name} (task ${b.task}) has waited for the ${b.on} without a timeout for ${(b.for_ns / 1e9).toFixed(1)} s of lab time `
  + `(since ${(b.since_ns / 1e9).toFixed(3)} s), not for its own ${b.own}; return addresses ${b.return_addresses.join(', ') || 'none found'}`;

// the return addresses (disassembly notation) among the words of a stopped task's stack, in their order, those in the
// spans skip ([lo, hi) run-time: the kernel and its service wrappers) left out: words that follow a CALL of the image
export function stackReturns(img, words, skip = []) {
  const out = [];
  for (const w of words) {
    const o = w - IMAGE_BASE;
    if (o < 7 || o >= img.length || out.length >= CHAIN || skip.some(([lo, hi]) => w >= lo && w < hi)) continue;
    if ([5, 7].some((n) => callAt(img, o - n)?.len === n) || (img[o - 6] === 0xfc && img[o - 5] === 0xff) || (img[o - 2] === 0xf0 && (img[o - 1] & 0xfc) === 0xf0)) out.push(disasm_of(w));
  }
  return out;
}
// the watch of a play session's camera application (CA_TASK_ENTRIES' tasks), or null where the session has none of its
// tasks. lab.lt calls wait_ended at the end of each of the lab's waits; asleep() whether the camera sleeps
export function watchApp(lab, asleep) {
  const nk = lab.nk, sim = lab.sim;
  const tasks = [...nk.tasks()].filter(([, [e]]) => CA_TASK_ENTRIES.includes(e)).map(([id, [e]]) => ({ id, name: NAMES.get(e) ?? `the task of entry ${h8(e)}` }));
  if (tasks.length === 0) return null;
  const span = (list) => { const r = list.map(runtime); return [Math.min(...r), Math.max(...r) + 0x400]; };
  const skip = [span(Object.values(SVC)), span([...RTOS.keys()])];
  const words = (sp) => { try { return [...new Uint32Array(sim.read(sp, 4 * STACK_WORDS).slice().buffer)]; } catch { return []; } };
  const w = new AppWait({ tasks, tcb: (t) => nk.tcb(t), read: (a, n) => sim.read(a, n), now: () => lab.lab_time(), chain: (sp) => stackReturns(lab.image, words(sp), skip), asleep });
  w.look();
  lab.lt.wait_ended = () => w.look();
  return w;
}
