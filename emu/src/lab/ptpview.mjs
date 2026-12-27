// S-HOSTVIEW: the live view's picture for a PC that controls the shooting (docs/hle-gaps/4.10.md 4.10.14), where MVR,
// whose tasks make one of each live view frame on the camera, does not run. Its last two steps run natively: the taker
// of a free buffer of the three (E143 0x51885045) and the publisher (0x51885082, D), from which operation 0x9484 takes
// the newest picture that it has not sent. Between them the stand-in writes S-SCENE's frame at that moment as a JPEG of
// the size the application keeps for property D06D (setting 618, 1280 x 960 from the control's start, X). The functions
// and the sizes are src/fw/facts-tether.mjs hostView's.
//
// A picture the PC does not fetch is replaced by the next (0x518850fd.., D), so none is made for nobody: each 0x9484
// makes one first, if FRAME_NS have passed since the last. Assumed (I): that rate, 30 a second; the JPEG's quality, the
// lab's own; no picture while the application has its through image stopped; the publisher's record absent (a0 0, which
// it takes as a frame with nothing in its index block, D). While the exposure runs the publisher drops what it is given
// (state 4 or 5, 0x518850ba..0x518850c8, D), and the PC gets nothing new.
import { hostRecord, hostView } from '../fw/facts-tether.mjs';
import { ruleOf } from '../fw/rules.mjs';
import * as SC from './scene.mjs';
import { jpegOfFrame } from './jpeg.mjs';

const FRAME_NS = 1e9 / 30;
export const VIEW_ROOM = 0x25800;                    // the size of the buffer MVR's job names for the codec (D)

export const hostRecordFacts = (image) => ruleOf(image, 'hostRecord', () => hostRecord(image));

export class HostView {
  constructor(session, control, Refused) {
    this.s = session; this.lab = session.lab; this.control = control; this.Refused = Refused;
    this.F = ruleOf(this.lab.image, 'hostView', () => hostView(this.lab.image));
    this.last = null; this.made = 0; this.size = null;
  }
  on() { return this.control.values.includes(this.lab.get(this.control.id)) && !this.s.through_off; }
  // the picture for an operation 0x9484 about to be sent; its JPEG, or null where none is made
  frame() {
    const { s, lab, F } = this, now = lab.lab_time(), sc = s.scene;
    if ((this.last !== null && now - this.last < FRAME_NS) || !this.on()) return null;
    const v = lab.get(F.size.id), size = F.size.sizes[v];
    if (!size) throw new this.Refused(`S-HOSTVIEW: the live view's size, setting ${F.size.id}, is ${v}: 0 to ${F.size.sizes.length - 1} are read`);
    const view = sc?.liveview ? { scene: sc, t: now / 1e9, frame_no: SC.moves(sc) ? this.made + 1 : SC.stillSeed(sc), window: s.lv_window() } : null;
    const jpeg = jpegOfFrame(s.picture_frame(view, size));
    if (jpeg.length > VIEW_ROOM) throw new this.Refused(`S-HOSTVIEW: a live view picture of ${jpeg.length} bytes, its buffer has ${VIEW_ROOM}`);
    const to = lab.call(F.free, {}, null, null, 2000000).d0 >>> 0;
    if (!to) return null;                                                           // all three in use
    lab.sim.write(to, jpeg);
    lab.call(F.publish, { d0: to, d1: jpeg.length, a0: 0 }, null, null, 2000000);
    this.last = now; this.made += 1; this.size = size;
    return jpeg;
  }
}
