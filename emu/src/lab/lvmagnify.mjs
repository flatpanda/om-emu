// S-LVMAGNIFY: the shooting component's part in magnify, where the HLS components do not run (S-TRAACK's sessions:
// control camapp 1, the default on every body but E143, E146 and E147, and camapp 2; docs/model-survey.md finding 187;
// D unless tagged, the addresses in src/fw/facts.mjs liveMagnify).
//
// The Magnify button, the main dial and the arrows reach OlyHfwOpeShoot, which sends the shooting component a request
// (a TRA) for each: startZoomFrame, setThroughType, zoomThrough, scrollZoomThrough, endZoomFrame. The component's
// functions hand it to the application's own CtrLVZoomController, which sets magnify's words and settings and gives the
// capture driver the area (setZoomImage, setMagnifyAfFrame). Under S-TRAACK the request was answered 0 and nothing of
// that ran: the GUI showed "10x" over the whole picture (X, E118, E120, E122 and E144).
//
// The stand-in answers these five requests: it runs the controller's method the component would call, natively in the
// requesting task, then lets the request be deleted as S-TRAACK does and returns 0. What the component decides, as its
// code has it:
//   start          frame()
//   type 1, 0      frame(); zoom(6), 6 the rate the application last kept (setting 526)
//   through 0      normal() where the enlarged picture is shown, else nothing
//   through n      rate(n) where it is shown, else zoom(n)
//   scroll d, p    scroll(d, p)
//   end            normal()
// The first request also makes the controller, which nothing did here: its getter, then createLiveViewParts(),
// which joins it to the through image's capability (without it every method works on a null one; X, E118).
// zoom() is preceded by the controller's mode 1 as there. Not taken from the component: its refusals (a movie's own
// tele-converter, a capture in progress) and the events it answers with, which nobody waits for under S-TRAACK (I).
//
// setMagnifyAfFrame does nothing unless the through image's capability runs (CapThr_ThroughImage's state word:
// 0x01010202 in a live view, 0x01010102 with magnify, 0x02010202 stopped, in playback: X, E143 under control camapp 3).
// In these sessions the capability is never started and the word stays 0x02010202 (X, E118), though the lab shows a
// live view. So the stand-in writes the running state before the first request and the stopped one after normal(), and
// at no other time: outside magnify nothing changes. Only with S-SCENE's live view on: without it the lab has no
// picture to enlarge, and a session stays as it was. Switched off while the state is lent, the requests are answered
// on until normal(), or the picture would stay enlarged with the live view's return (X, E118 and E144).
import { FirmwareError, runtime, cat } from './hle.mjs';
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { liveMagnify } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';
import * as LV from './lvarea.mjs';

const RUNS = 0x01010202, STOPPED = 0x02010202;       // the capability's state: a live view, none
const RATE_KEPT = 6, MODE_USER = 1;                  // zoom()'s index for setting 526; who asked: the user
const D2_D3_A2_A3 = 0xf0;                            // the exec's CALL saves all four (its `call` sites, checked below)
const PARTS = 188;                                   // the controller's word that createLiveViewParts() sets
const rules = new WeakMap();
export const magnifyFns = (img) => { if (!rules.has(img)) rules.set(img, ruleOf(img, 'liveMagnify', () => liveMagnify(img))); return rules.get(img); };

// What the component does with a request: {method, d0, a1, mode}, or null for nothing. name: the request's (facts.mjs
// liveMagnify ids), args: its two arguments, shown: whether the enlarged picture is on
export function magnifyStep(name, [a, b], shown) {
  const zoom = (rate) => ({ method: 'zoom', d0: rate, mode: MODE_USER });
  if (name === 'start') return { method: 'frame' };
  if (name === 'end') return { method: 'normal' };
  if (name === 'type') return a === 1 ? { method: 'frame' } : a === 0 ? zoom(RATE_KEPT) : null;
  if (name === 'scroll') return { method: 'scroll', d0: a, a1: b };
  if (name === 'through') return shown ? a === 0 ? { method: 'normal' } : { method: 'rate', d0: a } : a === 0 ? null : zoom(a);
  throw new Error(`magnifyStep: no request ${name}`);
}

export class LvMagnify {
  constructor(session) { this.s = session; this.code = null; this.lent = false; this.runs = 0; }
  // S-TRAACK's exec at r for the request req with this id: true where it is one of magnify's and was answered here.
  // del: the request's delete (disassembly notation), run last as S-TRAACK runs it. calls: the exec was reached by
  // CALLS
  answer(r, req, id, del, calls) {
    const { s } = this, { lab } = s, { sim } = lab;
    if ((!s.scene?.liveview && !this.lent) || s.opts.mutant === 'no-lvmagnify') return false;
    const F = magnifyFns(lab.image), name = F && Object.keys(F.ids).find((k) => F.ids[k] === id);
    if (!name) return false;
    const step = magnifyStep(name, [sim.u32(req + 32), sim.u32(req + 36)], LV.magnifyShown(sim, LV.zoomFns(lab.image).magnify, s.lv_tele?.magnify));
    if (step === null) return false;
    const frame = calls ? null : sim.read(r.mdr - 2, 2);                           // the CALL's register mask and frame size
    if (!frame || frame[0] !== D2_D3_A2_A3) throw new FirmwareError(`S-LVMAGNIFY: the exec at ${h8(r.pc)} for request ${id} is not reached by a CALL that saves d2, d3, a2 and a3`);
    if (sim.u32(F.state) === STOPPED) { sim.write(F.state, pack('<I', RUNS)); this.lent = true; }
    const own = sim.u32(F.instance.word), parts = own !== 0 && sim.u32(own + PARTS) !== 0;
    // instance(0) -> a3; [create(a3);] [mode(a3, &1);] method(a3, d0, a1); [the state;] delete(req); return 0 from the
    // exec
    const at = this.code ??= lab.alloc(new Uint8Array(112), 4), one = at + 108, out = [];
    let n = 0;
    const put = (...b) => { const x = Uint8Array.from(b); out.push(x); n += x.length; }, imm = (v) => pack('<I', v >>> 0);
    const call = (f) => put(0xdd, ...imm(runtime(f.fn) - (at + n)), f.mask, f.size);
    put(0xfc, 0xdc, ...imm(0)); call(F.instance); put(0x93);                       // mov 0,a0; call; mov a0,a3
    if (!parts) { put(0x9c); call(F.create); }                                      // mov a3,a0; call
    if (step.mode !== undefined) { put(0x9c, 0xfc, 0xdd, ...imm(one)); call(F.mode); }   // mov a3,a0; mov one,a1; call
    put(0x9c, 0xfc, 0xcc, ...imm(step.d0 ?? 0), 0xfc, 0xdd, ...imm(step.a1 ?? 0)); call(F[step.method]);   // mov a3,a0; mov .,d0; mov .,a1; call
    if (step.method === 'normal' && this.lent) { put(0xfc, 0xcc, ...imm(STOPPED), 0xfc, 0x81, ...imm(F.state)); this.lent = false; }   // mov STOPPED,d0; mov d0,(state)
    put(0xfc, 0xdc, ...imm(req), 0xfc, 0xff, ...imm(runtime(del) - (at + n + 6)), 0x00, 0xdf, ...frame);   // mov req,a0; calls del; clr d0; ret
    sim.write(at, cat(...out)); sim.write(one, imm(step.mode ?? 0));
    sim.set_registers({ ...r, pc: at, fault: 0 });
    this.runs += 1;
    return true;
  }
}
