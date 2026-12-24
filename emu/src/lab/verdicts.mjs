// What a crash of the camera looks like in the lab: the ends the firmware itself gives a run, named (emu/FIDELITY-NOTES.md
// 8.4). Reports only: each ends a step that could not have gone on, or that the camera would have ended.
//
// The reset request. The firmware restarts the camera through the sub-CPU's watchdog: it gives it a time (fact
// 'scpu.watchdog', src/fw/facts.mjs scpuWatchdog: set(n seconds)) and branches to itself until the time is over. The lab
// models no expiry (the window's word is storage, or on E143's map unknown: src/dev/scpu.mjs), so without this the step
// ended at the unknown word on E143, E146 and E147 and as a hang elsewhere. resetWatch observes the set's entry and the
// inline requests, and ends the step with a FirmwareError that says so where the set is a reset:
//   - n = 1, whoever calls: every caller that gives 1 branches to itself after it (D, the 19 ported bodies);
//   - any other n but 0 whose caller goes on to a branch to itself (E130 gives 2 in one place, E118 10, D: scpuWatchdog).
// Every other set (0 stops the watchdog, 10 is the running system's, 15 an update's) is the firmware's housekeeping: it
// is kept in lab.watchdog_sets and runs on as before. It stays a failure of the step: a lab defect that makes the
// firmware give up must not pass as the camera's restart (docs/hle-gaps/4.1.md 4.1.26). CPU 0's only: a native second
// core's code runs without the lab's hooks (?: no session has met one).
import { fact, IMAGE_BASE } from '../fw/model.mjs';
import { callAt, WATCHDOG_E143 } from '../fw/facts.mjs';
import { insnLength } from '../core/cpu.mjs';
import { FirmwareError, where } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const RESET_REQUEST = 'the firmware asked for a reset of the camera';
const AFTER_SPAN = 160, CHAIN_MAX = 4;      // instructions followed after a call; callers followed up a chain of returns

// Where the code after a return address goes, read straight on from it over calls and conditional branches: {spin: the
// offset of a branch to itself}, {ret: the bytes its return pops} or null (an unconditional jump elsewhere, or neither
// within AFTER_SPAN instructions). img: the main block's bytes, o the return address's offset.
export function afterCall(img, o) {
  for (let k = 0; k < AFTER_SPAN && o >= 0 && o + 3 <= img.length; k++) {
    const op = img[o];
    if (op === 0xca) return img[o + 1] === 0 ? { spin: o } : null;
    if (op === 0xdf || op === 0xde) return { ret: img[o + 2] };
    if (op === 0xcc || op === 0xdc || (op === 0xf0 && (img[o + 1] & 0xfc) === 0xf4) || (op === 0xf0 && img[o + 1] === 0xfc)) return null;
    o += callAt(img, o)?.len ?? insnLength(op, img[o + 1]);
  }
  return null;
}
// The callers of the function the CPU has just entered by a CALL, nearest first, as far as each does nothing but return
// (a wrapper): {calls: [run-time addresses of the CALL instructions], spin: the run-time address of the branch to itself
// the last one goes on to, or null}. regs at the entry; word(address) reads memory.
export function resetCallers(img, base, regs, word) {
  const calls = [];
  let ra = regs.mdr >>> 0, sp = regs.sp >>> 0;
  for (let k = 0; k < CHAIN_MAX; k++) {
    const o = ra - base, len = [7, 5].find((n) => callAt(img, o - n)?.len === n);
    if (len === undefined) break;                        // a call from outside the image (the lab's own)
    calls.push((ra - len) >>> 0);
    const next = afterCall(img, o);
    if (next?.spin !== undefined) return { calls, spin: (base + next.spin) >>> 0 };
    if (next === null) break;
    sp = (sp + img[o - 1] + next.ret) >>> 0;              // the CALL's frame, then the return's
    try { ra = word(sp) >>> 0; } catch { break; }
  }
  return { calls, spin: null };
}
// Install the observers (src/lab/menu.mjs native_init, before the kernel's boot, so that a start is covered too)
export function resetWatch(lab) {
  const w = fact('scpu.watchdog', WATCHDOG_E143), sim = lab.sim;
  lab.watchdog_sets = [];
  const end = (n, from, spin) => {
    throw new FirmwareError(`${RESET_REQUEST}: it set the sub-CPU's watchdog to ${n} s ${from}${spin === null ? '' : `, and waits for it at ${where(spin)}`} `
      + '(the lab does not restart the camera; the error logs and prints before it say why)');
  };
  lab.observe(w.set, (l, r) => {
    const n = r.d0 & 0xff;
    if (n === 0) { l.watchdog_sets.push({ n, calls: [], lab_ns: l.lab_time() }); return; }
    const { calls, spin } = resetCallers(l.image, IMAGE_BASE, r, (a) => sim.u32(a));
    if (n === 1 || spin !== null) end(n, calls.length ? `from ${calls.map((c, k) => (k ? `called from ${where(c)}` : where(c))).join(', ')}` : `for a call of the lab's (return ${h8(r.mdr)})`, spin);
    l.watchdog_sets.push({ n, calls, lab_ns: l.lab_time() });
  }, 'obs-watchdog');
  for (const a of w.inline ?? []) lab.observe(a, (l, r) => end(sim.u32(w.word) & 63, `at ${where(r.pc)}`, null), 'obs-watchdog-inline');
}
