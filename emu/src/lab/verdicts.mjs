// What a crash of the camera looks like in the lab: the ends the firmware itself gives a run, named (emu/FIDELITY-NOTES.md
// 8.4). Reports only: each ends a step that could not have gone on, or that the camera would have ended (but after a reset
// request with --on-reset restart, which starts the camera again within the step: host/session.mjs, docs/hle-gaps/4.7.md
// 4.7.64).
//
// The reset request. The firmware restarts the camera through the sub-CPU's watchdog: it gives it a time (fact
// 'scpu.watchdog', src/fw/facts.mjs scpuWatchdog: set(n seconds)) and branches to itself until the time is over. The
// lab models its expiry only with OM_WATCHDOG=on (H-SYSWDT, src/lab/syswdt.mjs; E143, E146 and E147): else the window's
// word is storage, or on E143's map unknown (src/dev/scpu.mjs), so without this the step ended at the unknown word on
// E143, E146 and E147 and as a hang elsewhere. resetWatch observes the set's entry and the inline requests, and ends
// the step with a FirmwareError that says so where the set is a reset:
//   - n = 1, whoever calls: every caller that gives 1 branches to itself after it (D, the 19 ported bodies);
//   - any other n but 0 whose caller goes on to a branch to itself (E130 gives 2 in one place, E118 10, D: scpuWatchdog).
// Every other set (0 stops the watchdog, 10 is the running system's, 15 an update's) is the firmware's housekeeping: it
// is kept in lab.watchdog_sets and runs on as before. It stays a failure of the step: a lab defect that makes the
// firmware give up must not pass as the camera's restart (docs/hle-gaps/4.1.md 4.1.26). CPU 0's code meets the watch
// through the lab's observers. A native second core's runs without them: coreResetWatch puts the same addresses in the
// core's stop table (src/lab/cpu1.mjs, cpu2.mjs, cpu3.mjs stops), and a reset there parks the core with the same text and
// its number, which fails the step as any other end of a second core does.
import { fact, IMAGE_BASE } from '../fw/model.mjs';
import { WATCHDOG_E143 } from '../fw/facts-const.mjs';
import { callAt } from '../fw/facts-scan.mjs';
import { insnLength } from '../core/cpu.mjs';
import { FirmwareError, runtime, where } from './hle.mjs';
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
// The call of the image that ends at a return address (run time): CALL d32 or d16, or CALLS d32, d16 or (An); null for a
// call from outside the image and for a word that is no return address (MDR also holds a product's or a division's high
// word)
export function lastCall(img, base, ra) {
  const o = ra - base, at = (n, ...b) => b.every((x, k) => img[o - n + k] === x);
  if (!(o >= 7 && o < img.length)) return null;
  const len = [7, 5].find((n) => callAt(img, o - n)?.len === n) ?? (at(6, 0xfc, 0xff) ? 6 : at(4, 0xfa, 0xff) ? 4 : at(2, 0xf0) && (img[o - 1] & 0xfc) === 0xf0 ? 2 : null);
  return len === null ? null : (ra - len) >>> 0;
}
// The callers of the function the CPU has just entered by a CALL, nearest first, as far as each does nothing but return
// (a wrapper): {calls: [run-time addresses of the CALL instructions], spin: the run-time address of the branch to itself
// the last one goes on to, or null}. regs at the entry; word(address) reads memory.
export function resetCallers(img, base, regs, word) {
  const calls = [];
  let ra = regs.mdr >>> 0, sp = regs.sp >>> 0;           // sp: after the set's own CALL, then each caller's own
  for (let k = 0; k < CHAIN_MAX; k++) {
    const o = ra - base, len = [7, 5].find((n) => callAt(img, o - n)?.len === n);
    if (len === undefined) break;                        // a call from outside the image (the lab's own)
    calls.push((ra - len) >>> 0);
    const next = afterCall(img, o);
    if (next?.spin !== undefined) return { calls, spin: (base + next.spin) >>> 0 };
    if (next === null) break;
    // the caller's return reads its word at its own SP + the bytes it pops, and leaves SP there: the next caller's own, its
    // CALL's frame gone (src/core/cpu.mjs CALL, RET). The set's CALL frame alone is still on the stack here
    sp = (sp + (k === 0 ? img[o - 1] : 0) + next.ret) >>> 0;
    try { ra = word(sp) >>> 0; } catch { break; }
  }
  return { calls, spin: null };
}
const resetText = (n, from, spin) => `${RESET_REQUEST}: it set the sub-CPU's watchdog to ${n} s ${from}${spin === null ? '' : `, and waits for it at ${where(spin)}`} `
  + '(the lab does not restart the camera; the error logs and prints before it say why)';
// the same, kept in lab.reset_asked for the Player's fail (host/session.mjs onReset)
const resetAsked = (lab, n, from, spin) => {
  lab.reset_asked = { seconds: n, from, lab_ns: lab.lab_time() };
  return resetText(n, from, spin);
};
// The watchdog's set entered with regs {d0, mdr, sp} on the core whose memory word(address) reads: the reset request's
// text, or null for a set that is housekeeping, kept in lab.watchdog_sets (with the core's number, where it is not CPU 0)
function watchdogSet(lab, regs, word, core = 0) {
  const n = regs.d0 & 0xff, { calls, spin } = n === 0 ? { calls: [], spin: null } : resetCallers(lab.image, IMAGE_BASE, regs, word);
  if (n === 1 || spin !== null) return resetAsked(lab, n, calls.length ? `from ${calls.map((c, k) => (k ? `called from ${where(c)}` : where(c))).join(', ')}` : `for a call of the lab's (return ${h8(regs.mdr)})`, spin);
  lab.watchdog_sets.push({ n, calls, lab_ns: lab.lab_time(), ...(core && { core }) });
  return null;
}
// Install the observers (src/lab/menu.mjs native_init, before the kernel's boot, so that a start is covered too)
export function resetWatch(lab) {
  const w = fact('scpu.watchdog', WATCHDOG_E143), sim = lab.sim;
  lab.watchdog_sets = [];
  lab.observe(w.set, (l, r) => {
    const text = watchdogSet(l, r, (a) => sim.u32(a));
    if (text !== null) throw new FirmwareError(text);
  }, 'obs-watchdog');
  for (const a of w.inline ?? []) lab.observe(a, (l, r) => { throw new FirmwareError(resetAsked(l, sim.u32(w.word) & 63, `at ${where(r.pc)}`, null)); }, 'obs-watchdog-inline');
}
// The same watch in a native second core's stop table (run-time pc -> [name, handler(api)], src/core/cores.mjs _api):
// a set that is housekeeping runs on, as the core's other observing stops do
export function coreResetWatch(lab, core, table) {
  const w = fact('scpu.watchdog', WATCHDOG_E143);
  table.set(runtime(w.set), ['obs-watchdog', (api) => {
    const text = watchdogSet(lab, { d0: api.R[0], mdr: api.R[11], sp: api.R[8] }, (a) => api.u32(a), core);
    return text === null ? 'step' : api.park(`core ${core}: ${text}`);
  }]);
  for (const a of w.inline ?? []) table.set(runtime(a), ['obs-watchdog-inline', (api) => api.park(`core ${core}: ${resetAsked(lab, api.u32(w.word) & 63, `at ${where(api.R[9])}`, null)}`)]);
}
