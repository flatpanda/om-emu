// S-HOSTVIEW: the live view's picture for a PC that controls the shooting (docs/hle-gaps/4.10.md 4.10.14) or for a
// station on the camera's Wi-Fi (RemoteView below, 4.10.20), where MVR, whose tasks make one of each live view frame on
// the camera, does not run. Its last two steps run natively: the taker of a free buffer of the three (E143 0x51885045)
// and the publisher (0x51885082, D), from which operation 0x9484 takes the newest picture that it has not sent. Between
// them the stand-in writes S-SCENE's frame at that moment as a JPEG of the size the application keeps for property D06D
// (setting 618, 1280 x 960 from the control's start, X). The functions and the sizes are src/fw/facts-tether.mjs
// hostView's.
//
// A picture the PC does not fetch is replaced by the next (0x518850fd.., D), so none is made for nobody: each 0x9484
// makes one first, if FRAME_NS have passed since the last. Assumed (I): that rate, 30 a second; the JPEG's quality, the
// lab's own; no picture while the application has its through image stopped; the publisher's record absent (a0 0, which
// it takes as a frame with nothing in its index block, D). While the exposure runs the publisher drops what it is given
// (state 4 or 5, 0x518850ba..0x518850c8, D), and the PC gets nothing new.
import { hostRecord, hostView } from '../fw/facts-tether.mjs';
import { remoteView } from '../fw/facts-wireless.mjs';
import { FirmwareError } from './errors.mjs';
import { pack } from '../util/bytes.mjs';
import { ruleOf } from '../fw/rules.mjs';
import * as SC from './scene.mjs';
import { jpegOfFrame } from './jpeg.mjs';

const FRAME_NS = 1e9 / 30;
export const VIEW_ROOM = 0x25800;                    // the size of the buffer MVR's job names for the codec (D)

export const hostRecordFacts = (image) => ruleOf(image, 'hostRecord', () => hostRecord(image));

// S-SCENE's frame as a JPEG of [w, h], as the live view shows it at now (made: how many were made before it); black
// without the scene
function viewJpeg(s, [w, h], now, made) {
  const sc = s.scene, view = sc?.liveview ? { scene: sc, t: now / 1e9, frame_no: SC.moves(sc) ? made + 1 : SC.stillSeed(sc), window: s.lv_window() } : null;
  return jpegOfFrame(s.picture_frame(view, [w, h]));
}

export class HostView {
  constructor(session, control, Refused) {
    this.s = session; this.lab = session.lab; this.control = control; this.Refused = Refused;
    this.F = ruleOf(this.lab.image, 'hostView', () => hostView(this.lab.image));
    this.last = null; this.made = 0; this.size = null;
  }
  on() { return this.control.values.includes(this.lab.get(this.control.id)) && !this.s.through_off; }
  // the picture for an operation 0x9484 about to be sent; its JPEG, or null where none is made
  frame() {
    const { s, lab, F } = this, now = lab.lab_time();
    if ((this.last !== null && now - this.last < FRAME_NS) || !this.on()) return null;
    const v = lab.get(F.size.id), size = F.size.sizes[v];
    if (!size) throw new this.Refused(`S-HOSTVIEW: the live view's size, setting ${F.size.id}, is ${v}: 0 to ${F.size.sizes.length - 1} are read`);
    const jpeg = viewJpeg(s, size, now, this.made);
    if (jpeg.length > VIEW_ROOM) throw new this.Refused(`S-HOSTVIEW: a live view picture of ${jpeg.length} bytes, its buffer has ${VIEW_ROOM}`);
    const to = lab.call(F.free, {}, null, null, 2000000).d0 >>> 0;
    if (!to) return null;                                                           // all three in use
    lab.sim.write(to, jpeg);
    lab.call(F.publish, { d0: to, d1: jpeg.length, a0: 0 }, null, null, 2000000);
    this.last = now; this.made += 1; this.size = size;
    return jpeg;
  }
}

// The same place for a station on the camera's Wi-Fi: the pair beside USB's (E143 0x517fd804 and 0x517fd860; the
// callers choose between them by setting 49985, 0x505474a6..0x505474c3, D), from which WIFI_REMO sends the newest
// picture once the last one was answered. The size is switch_cammode's second parameter. No request asks for a picture
// here, so one is made at each of the lab's deliveries (WifiManager.tick), at most 30 a second, while the stream's word
// says open; the display's own through image is stopped behind Device Connection's page meanwhile (X). The record given
// with it has the kind of a plain picture (0) and its size, which item 26 of the extension repeats; its offsets and
// aspect are 0 (I). A movie's kind, whose seconds the camera adds, is not made
const RECORD = 28;
export class RemoteView {
  constructor(session) {
    this.s = session; this.lab = session.lab;
    this.F = ruleOf(this.lab.image, 'remoteView', () => remoteView(this.lab.image));
    this.last = null; this.made = 0; this.jpeg = null;
  }
  u16(a) { const b = this.lab.sim.read(a, 2); return b[0] | b[1] << 8; }
  tick() {
    const { s, lab, F } = this, now = lab.lab_time();
    if ((this.last !== null && now - this.last < FRAME_NS) || this.u16(F.open) !== 1) return;
    const v = this.u16(F.size), size = F.sizes[v];
    if (!size) throw new FirmwareError(`S-HOSTVIEW: the station's live view size is ${v}: 0 to ${F.sizes.length - 1} are read`);
    const to = lab.call(F.free, {}, null, null, 2000000).d0 >>> 0;
    if (!to) return;
    const jpeg = viewJpeg(s, size, now, this.made);
    if (jpeg.length > VIEW_ROOM) throw new FirmwareError(`S-HOSTVIEW: a live view picture of ${jpeg.length} bytes, its buffer has ${VIEW_ROOM}`);
    lab.sim.write(to, jpeg);
    const record = new Uint8Array(RECORD);
    record.set(pack('<HH', ...size), 4);
    lab.call(F.publish, { d0: to, d1: jpeg.length, a0: lab.alloc(record, 4) }, null, null, 2000000);
    this.last = now; this.made += 1; this.jpeg = jpeg;
  }
}
