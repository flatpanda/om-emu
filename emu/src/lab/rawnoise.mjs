// The image library's unit 11 for the lab's sessions: the window code its go calls (H-WINDOW), and the library's noise
// reduction on a mosaic run natively on S-RAWNR (src/dev/rawnr.mjs), which REC asks for before a multiple exposure is
// added up and over a High Res Shot's composed frame, and ISEQ_PROC over Live GND's (docs/hle-gaps/4.3.md 4.3.121).
import { FirmwareError, MEMCPY, runtime } from './hle.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

// H-WINDOW (docs/hle-gaps/4.3.md 4.3.20): the image library's runs of its unit 11 at 0x9c400000 (src/dev/imgpro11.mjs)
// natively. Its go (E143 0x5050bb99) enables IRQ 296, writes
// +0x028 = 1 (GO11_FORM) and with interrupts off calls the flash library's window code (E143 0x3ffe1bbd), which the
// lab does not hold at the window's run-time 0x50002000.. (its flash view is the main block): the boot copies the
// window's 4 KiB from the main block (docs/om1-cores-spec.md section 2: E143 T + 0x11a8f000), where the code is
// WIN11_FORM, `+0x020 = 7, +0x00c = 1, +0x018 = 1; retf` (E143 0x51a70bbd, D). The forms are read on each body: the
// go's form once in the block, its second call's target T, the window code's form once in the block at S, S - T a
// multiple of 4 KiB, and the flash library's memcpy (hle.mjs MEMCPY, the port's) at the same distance holding
// memcpy's head as the window copy holds it (MEMCPY_HEAD, E143 0x51a708ea: so S - T is the window's copy). X: E143
// 0x51a70bbd (T + 0x11a8f000), E146 0x51a82bbd (0x3ffe1bbd + 0x11aa1000), E147 0x51a8cd22 (0x3ffe1d22 + 0x11aab000)
const GO11_FORM = [0x80, 0x01, 0xfc, 0x81, 0x28, 0x00, 0x40, 0x9c];
const WIN11_FORM = [0x80, 0x07, 0xfc, 0x81, 0x20, 0x00, 0x40, 0x9c, 0x80, 0x01, 0xfc, 0x81, 0x0c, 0x00, 0x40, 0x9c,
  0xfc, 0x81, 0x18, 0x00, 0x40, 0x9c, 0xde, 0x00, 0x00];
const MEMCPY_HEAD = [0x43, 0x00, 0xa0, 0x00, 0xc9, 0x05];
export function findForm(img, form, from = 0) {
  const at = [];
  for (let p = img.indexOf(form[0], from); p >= 0 && p + form.length <= img.length; p = img.indexOf(form[0], p + 1)) {
    let k = 1;
    while (k < form.length && img[p + k] === form[k]) k++;
    if (k === form.length) at.push(p);
  }
  return at;
}
// {form: the go's +0x028 write, call: T, window: S, delta} in the disassembly notation, or {skip: the reason}
export function unit11Window(img, memcpy = MEMCPY) {
  const gos = findForm(img, GO11_FORM);
  if (gos.length !== 1) return { skip: `unit 11's go (mov 1,d0; mov d0,(0x9c400028)) found ${gos.length} times in the main block, want 1` };
  const g = gos[0], calls = [];
  for (let p = g + GO11_FORM.length, k = 0; k < 3; k++, p += 7) {
    if (img[p] !== 0xDD) return { skip: `unit 11's go at ${h8(0x50000000 + g)}: no three d32 calls after its +0x028 write` };
    calls.push((0x50000000 + p + (img[p + 1] | img[p + 2] << 8 | img[p + 3] << 16 | img[p + 4] << 24)) >>> 0);
  }
  const T = calls[1], wins = findForm(img, WIN11_FORM);
  if (wins.length !== 1) return { skip: `the window code's start of unit 11 found ${wins.length} times in the main block, want 1` };
  const S = (0x50000000 + wins[0]) >>> 0, delta = (S - T) >>> 0, m = (memcpy + delta - 0x50000000) >>> 0;
  if (delta & 0xfff) return { skip: `the window code ${h8(S)} lies ${h8(delta)} from the go's call ${h8(T)}, not a multiple of 4 KiB` };
  if (!MEMCPY_HEAD.every((v, i) => img[m + i] === v)) return { skip: `the window's copy at ${h8(delta)} from its run-time notation holds no memcpy at ${h8(memcpy + delta)}` };
  return { form: (0x50000000 + g) >>> 0, call: T, window: S, delta };
}
// H-WINDOW: the go's call of the window code W.call (unit11Window's) runs the code at its source W.window in the
// run-time image (its form checked there: a range S-STALERAM fills would not hold it); onCall at each call. The hook
// stays until the caller deletes it (lab.hooks.delete(runtime(W.call)))
export function hookWindow(lab, W, onCall = () => {}) {
  const win = runtime(W.window), form = lab.sim.read(win, WIN11_FORM.length);
  if (!WIN11_FORM.every((v, i) => form[i] === v)) throw new FirmwareError(`H-WINDOW: the run-time image's ${h8(win)} (disasm ${h8(W.window)}) does not hold the window code's form`);
  lab.hook(W.call, (h, r) => { onCall(); lab.sim.set_registers({ ...r, pc: win, fault: 0 }); }, 'H-WINDOW');
}
// The same for the whole session, from the first caller on: the window is there on the camera at all times. Returns
// {calls: how many goes went through it}; throws where the forms are not found
export function openWindow(lab) {
  if (lab.window11) return lab.window11;
  const W = ruleOf(lab.image, 'unit11Window', () => unit11Window(lab.image)), open = { calls: 0 };
  if (W.skip) throw new FirmwareError(`H-WINDOW: ${W.skip}: unit 11 cannot be started (docs/hle-gaps/4.3.md 4.3.20)`);
  hookWindow(lab, W, () => { open.calls += 1; });
  lab.window11 = open;
  return open;
}
// The library's function at `at` (facts-imglib.mjs rawNoise), a request of kind 18 a pass, natively, watched: asked(a) at
// each call with its record's address, which throws or returns what it is; ended(what) where it returned 0. Another status
// stops the session. The caller deletes the hook (lab.hooks.delete(runtime(at)))
export function watchNoise(lab, at, name, { asked, ended }) {
  openWindow(lab);
  lab.hook(at, (h, r) => {
    const a = r.a0 >>> 0, what = asked(a), back = r.mdr >>> 0;
    lab.hook_rt(back, (g, q) => {
      lab.hooks.delete(back);
      if (q.d0 & 0xffff) throw new FirmwareError(`${name}: the image library's noise reduction (${h8(at)}) of the record ${h8(a)} returned 0x${(q.d0 & 0xffff).toString(16)} (docs/hle-gaps/4.3.md 4.3.121)`);
      ended(what);
      lab.passthrough(q);
    }, name, true);
    lab.passthrough(r);
  }, name);
}
