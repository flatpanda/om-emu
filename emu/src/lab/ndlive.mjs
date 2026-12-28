// Live ND in the live view (LV Simulation; docs/hle-gaps/4.2.md 4.2.20, addresses E143's): what the firmware asks
// for, and which of the scene's frames the picture is the mean of. EXP, whose tasks the lab does not run in the live
// view, gives each frame the number of frames of 1/30 s that the shot's whole exposure time holds (0x505649a6: 1 to
// 960), or 0, and MVR has the image pipeline compose the live view of as many (D). The lab asks EXP's question with
// EXP's functions (src/fw/facts-livend.mjs) and S-SCENE's live view takes the mean of that many of its frames
// (scene.mjs meanFrame).
//   A-NDLV-1   the mean, as S-NDSUM's (A-NDSUM-1): of the scene's frames 1/30 s apart, each held to the sensor's
//              range, in linear light, over the last `count` of them or as many as there are since the scene last
//              changed or came back (the names in ISEQ's table, reset, countup and retention, I); above MOST frames
//              that many of them, evenly spaced. MVR's and the DSP's arithmetic for it is not read
import { ruleOf } from '../fw/rules.mjs';
import { liveNdView } from '../fw/facts-livend.mjs';

export const MOST = 64;                                    // the frames a picture is made of at most: the lab's cost
const s16 = (v) => v << 16 >> 16;
const rules = new WeakMap();                               // (by image: a patched one's rules are kept by no one else)
function functionsOf(image) {
  if (!rules.has(image)) rules.set(image, ruleOf(image, 'liveNdView', () => liveNdView(image) ?? null));
  return rules.get(image);
}

// The number of frames the firmware asks the live view to be composed of now: 0 with Live ND or its LV Simulation
// off, where EXP does not ask for it (LIVE answers 1, the live view's own exposure) or on a body whose code has not
// the forms (E134's, E139's, E144's and E148's firmware asks too, in a form the rule does not read: their live view
// stays one frame, 4.2.20). Live ND's property is 0 in the modes that have none (X: P, A, B and movie), whatever the
// setting is. No lab time passes
export function askedFrames(lab) {
  const f = functionsOf(lab.image);
  if (f === null) return 0;
  const mt = lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false;
  const call = (fn, d0 = 0, d1 = 0) => lab.call(fn, { d0, d1, a0: 0 }, null, null, 2000000).d0 | 0;
  try {
    if ([f.nd, f.lv].some((k) => (call(f.get, k) & 0xFF) !== 1) || (call(f.live) & 0xFF) === 1) return 0;
    return call(f.count, s16(call(f.whole, s16(call(f.tv))))) & 0xFFFF;
  } finally { if (mt?.machineTime) mt.timeHold(held); }
}

// The numbers of the frames (one each 1/30 s of lab time) whose mean is shown at the frame `now`, the last first:
// count of them, none before `first`; above MOST every d-th, on multiples of d, so that a later picture keeps the
// same ones
export function framesOf(now, count, first) {
  const d = Math.ceil(count / MOST), last = d > 1 ? now - now % d : now;
  const n = Math.min(Math.floor(count / d), Math.floor((last - first) / d) + 1);
  return n > 1 ? Array.from({ length: n }, (_, k) => last - k * d) : [now];
}
