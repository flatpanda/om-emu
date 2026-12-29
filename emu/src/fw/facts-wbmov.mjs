// WB_MOV, the task that keeps the live view's and a movie's white balance (src/lab/livewb.mjs, livewbold.mjs;
// docs/hle-gaps/4.3.md 4.3.125).
import { insnLength } from '../core/cpu.mjs';
import { u32 } from '../util/bytes.mjs';
import { bytesAt, callAt, findBytes, isRet } from './facts-scan.mjs';

// The end of its start function: `clr d0; movhu d0,(STATE); mov 6,d0; mov d0,(abs32); movhu (abs32),d0`, after the two
// calls that cancel its timers 0 and 1 (`mov 1,d0` between them). A handler begins `mov a0,aN; mov (O,aN),d0; cmp 1,d0`:
// O is the command's place in the context
const START_END = [0x00, 0xfc, 0x83, null, null, null, null, 0x80, 0x06, 0xfc, 0x81, null, null, null, null, 0xfc, 0xac], CODE = 0x50000000;
// The function behind the reply that says whose one-touch slot counts, 2 the still's, 3 the movie's (E144 0x50345548, E148
// 0x50349f89; E137, which has one set of slots, has none): it begins `mov 34129,d0; mov 0,a0; clr d1; call GET`
const SLOT_KIND = [0xfc, 0xcc, 0x51, 0x85, 0x00, 0x00, 0x90, 0x00, 0x04, 0xdd], SLOT_SPAN = 0x40;
const HANDLERS_SPAN = 0x40, HANDLER_SPAN = 0x180;
const handlerAt = (img, o) => ((img[o] === 0x92 || img[o] === 0x93) && bytesAt(img, o + 1, [0xfa, null, null, null, 0xa0, 0x01]) ? img[o + 3] | img[o + 4] << 8 : null);
// the calls of the code from o to end: {to, saves: the registers and the stack its callee's call names, as one number}
function callsOf(img, o, end) {
  const out = [];
  for (let p = o; p < end;) { const c = callAt(img, p); if (c) out.push({ to: c.to, saves: img[p + c.len - 2] << 8 | img[p + c.len - 1] }); p += c ? c.len : insnLength(img[p], img[p + 1]); }
  return out;
}

// Returns {cancel, idle, running, frame, arm, reply, slot_kind, context, command, state}: the timers' cancel and arm, the
// handlers of the task's states 0 and 1, its question for the last sensor frame, its reply to who asked, whose one-touch
// slot counts (null without such a function there), its context and the two words in it. D: E137 0x503322ca and 0x50332362 (command 1 there starts with another call than E144's), E144 0x50343ac2 and
// 0x50343be4, E148 0x50348503 and 0x50348625. {skip} where the form is another
export function wbMover(img) {
  const at = findBytes(img, START_END);
  const starts = at.map((o) => { const c = [5, 7].map((n) => callAt(img, o - n)).find(Boolean); return { o, cancel: c?.to ?? -1 }; })
    .filter(({ o, cancel }) => cancel > 0 && [5, 7].some((n) => [5, 7].some((m) => callAt(img, o - n - 2 - m)?.to === cancel)));
  if (starts.length !== 1) return { skip: `${starts.length} functions start as WB_MOV's, want one` };
  const [{ o, cancel }] = starts, state = u32(img, o + 3), found = [];
  for (let p = o + START_END.length; p < o + 0x400 && found.length < 2; p++) {
    const at = isRet(img, p - 3) ? handlerAt(img, p) : null;
    if (at !== null) found.push({ at: p, command: at });
  }
  if (found.length !== 2 || found[0].command !== found[1].command || found[0].at > o + START_END.length + HANDLERS_SPAN) return { skip: 'the two handlers of its states' };
  const [idle, running] = found, calls = callsOf(img, idle.at, running.at), after = callsOf(img, running.at, running.at + HANDLER_SPAN);
  // (the two arms: calls that save what cancel's do; E144 and E148 call their trace function twice in a row before them)
  const gone = after.findIndex((c) => c.to === cancel), saves = after[gone]?.saves, arm = calls.findIndex((c, i) => i > 0 && c.saves === saves && calls[i + 1]?.to === c.to);
  const reply = after.slice(gone).find((c) => c.to !== cancel)?.to;
  if (gone < 0 || arm < 1 || !calls.some((c) => c.to === reply)) return { skip: 'the calls of its first handler' };
  const command = (state - 4) >>> 0;
  let slot = null;
  for (let p = reply; p < reply + SLOT_SPAN && slot === null; p++) if (isRet(img, p - 3) && bytesAt(img, p, SLOT_KIND)) slot = CODE + p;
  return { cancel: CODE + cancel, idle: CODE + idle.at, running: CODE + running.at, frame: CODE + calls[arm - 1].to, arm: CODE + calls[arm].to, reply: CODE + reply, slot_kind: slot,
    context: (command - idle.command) >>> 0, command, state };
}
