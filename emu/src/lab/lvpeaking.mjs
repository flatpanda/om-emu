// S-LVPEAKING: the shooting component's part in the Peaking button, where the HLS components do not run (S-TRAACK's
// sessions: control camapp 1, the default on every body but E143, E146 and E147, and camapp 2; docs/hle-gaps/4.2.md
// 4.2.22; D unless tagged, the addresses in src/fw/facts-system.mjs livePeaking). S-LVMAGNIFY's sibling
// (lvmagnify.mjs), for the button beside it.
//
// The button reaches OlyHfwOpeShoot, which sends the component startMfAssist's request with the colour, or
// endMfAssist's. The component stores the colour in the through image's capability, 0 for the end, and has the live
// view's command 29 sent again, which carries the peaking's flag while the colour is not 0. Under S-TRAACK the request
// was answered 0 and none of that ran: the key did nothing (X, E144 and E130).
//
// The stand-in answers both requests: it runs the capability's getter, its setter and the command's sender natively in
// the requesting task, then lets the request be deleted as S-TRAACK does and returns 0. The sender does not look at the
// capability's state, which S-LVMAGNIFY has to lend for its own part (X, E144: the same command either way).
// Not taken from the component (I): its refusal while the AF works, the hold of its own notes, the end's way through
// magnify's controller while the enlarged picture is on, and the events it answers with.
// Only with S-SCENE's live view on, or to end what was begun in it: the application asks for the end at other keys too,
// with no peaking on, and that request is S-TRAACK's as before. On kind 3 the outline is S-ENGPEAK's (engpeak.mjs).
// There the command's last function (E122 0x502f0e28) keeps it back while a module word's bit 0x800 is clear
// (0x502f10ca, 0x50218668; D), as it is here (X), so the peaking's flag is taken where the sender puts it in the
// command (0x507808a5, facts-system.mjs throughFlag), not from the queue.
import { FirmwareError, runtime, cat } from './hle.mjs';
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { livePeaking, throughFlag } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { K3 } from './display.mjs';

const D2_D3_A2_A3 = 0xf0, COLOURS = 4;               // the exec's CALL saves all four; the colours white, black, red, yellow
const rules = new WeakMap();
export const peakingFns = (img) => { if (!rules.has(img)) rules.set(img, ruleOf(img, 'livePeaking', () => livePeaking(img))); return rules.get(img); };

export class LvPeaking {
  constructor(session) { this.s = session; this.code = null; this.on = false; this.runs = 0; this.watched = false; }
  // S-TRAACK's exec at r for the request req with this id: true where it is one of the two and was answered here (the
  // arguments are LvMagnify.answer's)
  answer(r, req, id, del, calls) {
    const { s } = this, { lab } = s, { sim } = lab;
    if ((!s.scene?.liveview && !this.on) || s.opts.mutant === 'no-lvpeaking') return false;
    const F = peakingFns(lab.image);
    if (!F || (id !== F.ids.start && (id !== F.ids.end || !this.on))) return false;
    const colour = id === F.ids.end ? 0 : sim.u32(req + F.arg);
    if (colour > COLOURS) throw new FirmwareError(`S-LVPEAKING: request ${id} asks for the colour ${colour}`);
    if (K3 && !this.watched) {                                                     // the flag of each command the sender builds
      const at = throughFlag(lab.image);
      if (!at) throw new FirmwareError('S-LVPEAKING: the image has no place that puts the peaking in the live view\'s command');
      lab.observe(at.none, () => { s.peak_flag = false; }, 'obs-peaking-none');
      lab.observe(at.on, () => { s.peak_flag = true; }, 'obs-peaking-on');
      this.watched = true;
    }
    const frame = calls ? null : sim.read(r.mdr - 2, 2);                           // the CALL's register mask and frame size
    if (!frame || frame[0] !== D2_D3_A2_A3) throw new FirmwareError(`S-LVPEAKING: the exec at ${h8(r.pc)} for request ${id} is not reached by a CALL that saves d2, d3, a2 and a3`);
    // get(0) -> a3; set(a3, colour); send(a3); delete(req); return 0 from the exec
    const at = this.code ??= lab.alloc(new Uint8Array(112), 4), out = [];
    let n = 0;
    const put = (...b) => { const x = Uint8Array.from(b); out.push(x); n += x.length; }, imm = (v) => pack('<I', v >>> 0);
    const call = (f) => put(0xdd, ...imm(runtime(f.fn) - (at + n)), f.mask, f.size);
    put(0xfc, 0xdc, ...imm(0)); call(F.get); put(0x93);                            // mov 0,a0; call; mov a0,a3
    put(0x9c, 0xfc, 0xcc, ...imm(colour)); call(F.set);                            // mov a3,a0; mov colour,d0; call
    put(0x9c); call(F.send);                                                       // mov a3,a0; call
    put(0xfc, 0xdc, ...imm(req), 0xfc, 0xff, ...imm(runtime(del) - (at + n + 6)), 0x00, 0xdf, ...frame);   // mov req,a0; calls del; clr d0; ret
    sim.write(at, cat(...out));
    sim.set_registers({ ...r, pc: at, fault: 0 });
    this.on = colour !== 0;
    this.runs += 1;
    return true;
  }
}
