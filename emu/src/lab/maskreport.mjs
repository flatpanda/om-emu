// The masked stretches of a session's step (src/core/maskwin.mjs) as its record and the summary give them
// (host/session.mjs maskReport): addresses in the disassembly notation, with the functions that masked and unmasked and
// their callers.
import { IMAGE_BASE } from '../fw/model.mjs';
import { callAt } from '../fw/facts-scan.mjs';
import { stackReturns } from './appwait.mjs';
import { disasm } from './hle.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

const STARTS = new WeakMap();      // image -> Uint32Array of the body offsets functions start at, ascending
// Where the image's functions start: the targets of its CALL and CALLS instructions. The scan reads every byte, so a
// 32-bit CALL's target counts as it is, a 16-bit one's or a CALLS' only right after a return (ret, retf, rets) or a nop's
// padding: a 16-bit displacement in data always lands in the image (I)
function starts(img) {
  let s = STARTS.get(img);
  if (s) return s;
  const set = new Set();
  const after = (t) => t >= 3 && (img[t - 3] === 0xdf || img[t - 3] === 0xde || (img[t - 2] === 0xf0 && img[t - 1] === 0xfc) || img[t - 1] === 0xcb);
  for (let o = 0; o + 4 <= img.length; o++) {
    const op = img[o];
    if (op !== 0xdd && op !== 0xcd && op !== 0xfc && op !== 0xfa) continue;
    const c = callAt(img, o);
    if (c !== null && c.to >= 0 && c.to < img.length && (op === 0xdd || after(c.to))) set.add(c.to);
  }
  s = Uint32Array.from(set).sort();
  STARTS.set(img, s);
  return s;
}
// the start of the function a run-time pc is in: the nearest one at or below it (I), or null outside the image
export function functionOf(img, pc) {
  const o = pc - IMAGE_BASE, s = starts(img);
  if (o < 0 || o >= img.length) return null;
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] <= o) lo = m + 1; else hi = m; }
  return lo ? s[lo - 1] + IMAGE_BASE : null;
}
const inImage = (img, pc) => pc >= IMAGE_BASE && pc < IMAGE_BASE + img.length;
// one pc: {pc, fn}, fn left out outside the image (a patch's or the lab's code, as run)
const place = (img, pc) => { const f = functionOf(img, pc); return { pc: h8(inImage(img, pc) ? disasm(pc) : pc), ...(f === null ? {} : { fn: h8(disasm(f)) }) }; };
const row = (img, s) => ({ insns: s.insns, from: place(img, s.from), ...(s.to === undefined ? {} : { to: place(img, s.to) }),
  ...(s.caller === null ? {} : { caller: place(img, s.caller) }), ...(s.level === null ? {} : { irq_level: s.level }),
  ...(s.count > 1 ? { times: s.count } : {}), ...(s.stack?.length ? { return_addresses: stackReturns(img, s.stack).map(h8) } : {}) });
// MaskWatch.take()'s answer -> the record's masked: {stretches: how many ended, longest: [row...], open: row or absent}.
// A row: insns; from, the instruction that masked (or the handler's first, with irq_level); to, the one that opened
// again; caller, the return address the masking function had in mdr (its caller, where it is a leaf); times, how often
// this from, to and caller came (insns the longest); return_addresses, those on the stack as the longest one ended
export const maskDoc = (img, t) => ({ stretches: t.stretches, longest: t.longest.map((s) => row(img, s)), ...(t.open ? { open: row(img, t.open) } : {}) });
export const maskText = (r) => `${r.insns} instructions, ${r.from.pc} (${r.irq_level !== undefined ? `interrupt level ${r.irq_level}` : `function ${r.from.fn ?? '?'}`}) to ${r.to ? r.to.pc : 'the end, still masked'}`
  + `${r.caller ? `, called from ${r.caller.pc} (function ${r.caller.fn ?? '?'})` : ''}`;
