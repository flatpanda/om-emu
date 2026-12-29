// The rule of facts.mjs for a focus series (Focus BKT, Focus Stacking): the AF library's functions of it.
import { u32 } from '../util/bytes.mjs';
import { callAt } from './facts-scan.mjs';

// The AF library's functions of a focus series (fact 'focusSeries'; docs/model-survey.md finding 207; E143's roles:
// docs/hle-gaps/4.4.md 4.4.15): {begin, reset, plan, target, end, back} as offsets. They stand one after the other about a
// state of their own. reset clears its words and sets the first position to -32768: `mov state,a0; clr d0; mov n,d1;
// call memset; mov -32768,d0; movhu d0,(first); ret` (E144 0x506b4e6d, n 34; E143 0x508c23dd, n 56), and the plan
// follows it (E144 0x506b4e89, E143 0x508c23f9). target, the first of them, opens with the lens record's getter and
// clears the byte before the state, `clr d0; call getter; mov a0,a3; clr d0; movbu d0,(state - 1)` (E144 0x506b4b49),
// which it sets where it holds its target at the range's end. back, which takes the lens to the first position, opens
// with the halfword after that position (E144 0x506b4dcb), which the end test sets to 1; the end test opens with the
// same getter (E144 0x506b4c67). begin keeps the lens's zoom step, which the end test compares, and opens as target
// does but for the move (E144 0x506b4e4e). Exactly one of each on E125, E134, E137, E139, E140, E142, E143, E144, E146, E147 and
// E148 (X, a byte scan; the places of bin/port.mjs where it has them, but on E139, where it has another function's).
// null without a reset of this form (E118, E120, E122, E129, E130, E132, E133 and E145)
const CLEAR = [0xfc, 0xdc, null, null, null, null, 0x00, 0x85, null, 0xdd, null, null, null, null, null, null, 0x2c, 0x00, 0x80, 0xfc, 0x83, null, null, null, null, 0xdf];
const RET = 3, STATE_SPAN = 0x100, TARGET_CLEARS = 10, BEGIN_CLEARS = 9;
export function focusSeries(img) {
  const at = (o, l) => l.every((b, k) => b === null || img[o + k] === b), le = (v) => [v, v >>> 8, v >>> 16, v >>> 24].map((b) => b & 0xFF);
  const all = (l) => { const r = []; for (let o = img.indexOf(l[0]); o >= 0; o = img.indexOf(l[0], o + 1)) if (at(o, l)) r.push(o); return r; };
  const resets = all(CLEAR).filter((o) => { const n = u32(img, o + 21) - u32(img, o + 2); return n > 0 && n < STATE_SPAN; });
  if (!resets.length) return null;
  if (resets.length > 1) throw new Error(`focusSeries: ${resets.length} resets of a focus series' state, want 1`);
  const reset = resets[0], state = u32(img, reset + 2), after = u32(img, reset + 21) + 2, one = (l, what) => {
    if (l.length !== 1) throw new Error(`focusSeries: ${l.length} places of ${what}, want 1`);
    return l[0];
  };
  const clears = all([0xfc, 0x82, ...le(state - 1)]), opens = (o) => (img[o] === 0x00 ? callAt(img, o + 1)?.to ?? null : null);
  const target = clears[0] - TARGET_CLEARS, begin = clears.at(-1) - BEGIN_CLEARS, getter = opens(target);
  if (getter === null || opens(begin) !== getter) throw new Error('focusSeries: the target\'s or the begin\'s opening is not clr d0; call getter');
  const set = one(all([0x80, 0x01, 0xfc, 0x83, ...le(after)]), 'the end test\'s mov 1,d0; movhu d0,(return)');
  let end = set;
  while (end > target && opens(end) !== getter) end--;
  if (end === target) throw new Error('focusSeries: no end test between the target and its store');
  return { begin, reset, plan: reset + CLEAR.length - 1 + RET, target, end, back: one(all([0xfc, 0xac, ...le(after)]), 'the return\'s movhu (return),d0') };
}

// The call by which target hands the lens driver its request block (E143 0x508c218c, a0 the block of 24 bytes), where it
// leaves the block's byte 13 unwritten: `mov 20,d0; movbu d0,(8,a1)` (byte 12) ... `clr d0; mov d0,(104,sp); call`. The
// builds of E146 and E147 have `movbu d0,(9,a1)` (E146 0x508dbce0) before the last store and clear it. Returns the call's
// offset, or null where the block is whole or there is no such series
const OPEN_BLOCK = [0x80, 0x14, 0xf8, 0x51, 0x08, 0xf8, 0x43, null, 0xf8, 0x71, 0x06, 0x00, 0x42, null, 0xdd], WHOLE_BLOCK = [...OPEN_BLOCK.slice(0, 12), 0xf8, 0x51, 0x09, ...OPEN_BLOCK.slice(12)];
export function focusOpenBlock(img) {
  const f = focusSeries(img);
  if (f === null) return null;
  const find = (l) => { for (let o = f.target; o < f.end; o++) if (l.every((b, k) => b === null || img[o + k] === b)) return o + l.length - 1; return null; };
  const open = find(OPEN_BLOCK);
  if (open === null && find(WHOLE_BLOCK) === null) throw new Error('focusOpenBlock: the target\'s request block is written in neither of the two known forms');
  return open;
}
