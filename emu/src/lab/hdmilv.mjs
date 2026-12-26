// Live view on the HDMI output (S-SCENE's frame, with --hdmi on and the HDMI device open; docs/hle-gaps/4.9.md 4.9.9).
// scene_attach (play.mjs) attaches S-SCENE's bank to the panel alone, so channel 0 had the GUI's planes only. Here the
// same bank is attached to channel 0 as well, through the firmware's own through-image path with the device type 4: the
// through permit 0x501c40d0(4, 1) and a second H-REQ to the TH API 0x501c3f4d, which programs IMG1 of channel 0 (X,
// E143, E146, E147). The API's HDMI branch (0x501c3f84..0x501c4003) is no gate: where its tests hold (one of them
// 0x501d6700, which answers 0 in the lab, X) it hands three of the request's fields to 0x501d6708, and either way it
// goes on to the attach (D).
//
// The rectangle: the camera's own request is not read (?), as for the panels (H-REQ). It is the one the application's
// own area functions give with the output open (lvarea.mjs), where it measures its histogram: at the aspect ratio 4:3
// VIEW, 1440 x 1080 at (240, 0) of the 1920 x 1080 window (X, the request 0x62a3eac0 on E143; the functions on E143,
// E146 and E147), at whose sides the GUI draws a line (X). Without those functions VIEW and the scene's middle 4:3 part.
//
// It is sent with the panel's request at the scene's attach, once the output opens with the live view already on, and
// after S-THROUGH's restart, where the application took IMG1 off channel 0 meanwhile. The frames then follow by
// themselves, since both channels fetch the one bank. With the device closed (the unplug) the attach and the permit are
// dropped; between the cable's removal and that close nothing is sent (X, E146 with a 480p sink: the panel's new
// attach 50 ms after the unplug brought a request for channel 0 with it, and the TH API, whose output was closing,
// left img[0] 0).
//
// A 480p output's pixels are not square: the firmware's view getter gives its 720 x 480 the shape 4:3 (X), so the
// request takes the part of the scene that has that shape, as on the panels (lvarea.mjs pixelShape). The mutant
// hdmi-no-view sends nothing (test/test_hdmi.mjs hdmiLiveSession's control).
import { ThRequest, HDMI_CHANNEL, HDMI_MASK, HDMI_TYPE, OPENED_WORD, PERMIT_WORD, IMG_STATE, IMG_STATE_STRIDE }
  from './display.mjs';
import { lvArea, sensorCrop, tapsInside } from './lvarea.mjs';
import { FirmwareError } from './hle.mjs';
import { deepEqual } from '../util/equal.mjs';
import { hex8 } from '../util/hex.mjs';

export const VIEW = { size: [1440, 1080], at: [240, 0] };

export class HdmiView {
  constructor(session) {
    this.s = session;
    this.start = null;             // the start address of the request channel 0 holds, null with none
    this.due = true;               // a request is to be sent at the next sync that may
    this.frame = null;             // the scene's frame in the bank: its size and place
    this.sent = null;              // the geometry of the request it holds
    this.sends = 0;
    this.pixel = null;             // an output pixel's width by its height, read once each time it opens
  }
  // the scene's attach (scene_attach): this channel's request with the panel's, from the frame it has just loaded
  attach() {
    const { width, height, crop } = this.s.lab.img;
    this.frame = { size: [width, height], at: crop };
    this.due = true;
    this.sync();
  }
  // whether the firmware has the HDMI device open
  open() { return !!(this.s.lab.sim.u32(OPENED_WORD) & HDMI_MASK); }
  // the request's geometry now: the rectangle of the output and the middle part of the frame with its aspect ratio
  geometry() {
    const { s, frame } = this, view = (s.lv_native() ? s.hist_area(HDMI_TYPE) ?? lvArea(s.lab, 'hdmi') : null) ?? VIEW;
    const [part, size] = sensorCrop([view.size[0] * (this.pixel ?? 1), view.size[1]], frame.size), [[x, y], src] = tapsInside(part, size, view.size, frame.size);
    return { crop: [frame.at[0] + x, frame.at[1] + y], src, size: view.size, at: view.at };
  }
  // Called at a step's end (CamApp.pump), where the harness may call the firmware
  sync() {
    const { s } = this, { lab } = s;
    if (!this.open() || !lab.line_ns.has('hdmi')) { this.closed(); return; }
    if (!this.due || s.lv === null || !s.scene?.liveview || s.through_off || !s.hdmi_plugged || s.opts.mutant === 'hdmi-no-view') return;
    if (this.pixel === null) this.pixel = (s.lv_native() ? lvArea(lab, 'hdmi')?.pixel : null) ?? 1;
    const g = this.geometry(), held = this.held();
    // (while the application's histogram runs on the output its area holds, and the setting's waits: play.mjs hist_message)
    this.due = held && s.lv_native() && s.hist_area(HDMI_TYPE) !== null;
    if (held && deepEqual(g, this.sent)) return;
    lab.through_permit('hdmi', 1);
    this.request(g);
  }
  // whether channel 0's img[0] holds the request's frame
  held() { return this.start !== null && this.s.lab.sim.u32(IMG_STATE + IMG_STATE_STRIDE * HDMI_CHANNEL) === this.start; }
  // the application's histogram starts on the output (play.mjs lv_follow): its area first; true when it sent
  follow() {
    const { s } = this;
    if (!s.hdmi_plugged || !s.lv_native() || s.hist_area(HDMI_TYPE) === null || !this.held() || !(s.lab.sim.u32(PERMIT_WORD) & HDMI_TYPE)) return false;
    const g = this.geometry();
    if (deepEqual(g, this.sent)) return false;
    this.request(g, true);
    return true;
  }
  request(g, nested = false) {
    const th = this.s.lab.live_view('hdmi', ThRequest.scaled(HDMI_TYPE, this.s.lv.address, g.crop, g.src, g.size, g.at), [], [], nested);
    if (th.img0 !== th.start) throw new FirmwareError(`S-SCENE on HDMI: the TH API left img[0] = ${hex8(th.img0)}, not the request's start ${hex8(th.start)}`);
    this.start = th.start; this.sent = g;
    this.sends += 1;
  }
  closed() {
    this.due = true;
    this.pixel = null;
    if (this.start === null) return;
    const { lab } = this.s;
    this.start = null;
    lab.img_attach.delete(HDMI_CHANNEL);
    if (lab.sim.u32(PERMIT_WORD) & HDMI_TYPE) lab.through_permit('hdmi', 0);
  }
}
