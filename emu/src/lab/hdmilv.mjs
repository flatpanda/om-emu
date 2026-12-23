// Live view on the HDMI output (S-SCENE's frame, with --hdmi on and the HDMI device open; docs/hle-gaps/4.9.md 4.9.9).
// scene_attach (play.mjs) attaches S-SCENE's bank to the panel alone, so channel 0 had the GUI's planes only. Here the
// same bank is attached to channel 0 as well, through the firmware's own through-image path with the device type 4: the
// through permit 0x501c40d0(4, 1) and a second H-REQ to the TH API 0x501c3f4d, which programs IMG1 of channel 0 (X,
// E143, E146, E147). The API's HDMI branch (0x501c3f84..0x501c4003) is no gate: where its tests hold (one of them
// 0x501d6700, which answers 0 in the lab, X) it hands three of the request's fields to 0x501d6708, and either way it
// goes on to the attach (D).
//
// The rectangle: the camera's own request is not read (?), as for the panels (H-REQ). VIEW is the main area of the
// histogram request E143's application makes with the cable in, 1440 x 1080 at (240, 0) of the 1920 x 1080 window (X,
// 0x62a3eac0), a 4:3 view; the GUI draws a line at each of its sides (X). It shows the middle 4:3 part of the scene.
// That E146 and E147 use the same rectangle is I (the same GUI picture; their request word was not placed).
//
// It is sent with the panel's request at the scene's attach, once the output opens with the live view already on, and
// after S-THROUGH's restart, where the application took IMG1 off channel 0 meanwhile. The frames then follow by
// themselves, since both channels fetch the one bank. With the device closed (the unplug) the attach and the permit are
// dropped. The mutant hdmi-no-view sends nothing (test/test_hdmi.mjs hdmiLiveSession's control).
import { ThRequest, HDMI_CHANNEL, HDMI_MASK, HDMI_TYPE, OPENED_WORD, PERMIT_WORD, IMG_STATE, IMG_STATE_STRIDE } from './display.mjs';
import { FirmwareError } from './hle.mjs';
import { hex8 } from '../util/hex.mjs';

export const VIEW = { size: [1440, 1080], at: [240, 0] };

export class HdmiView {
  constructor(session) {
    this.s = session;
    this.start = null;             // the start address of the request channel 0 holds, null with none
    this.due = true;               // a request is to be sent at the next sync that may
    this.source = null;            // the 4:3 part of the scene's frame and its place in the bank
    this.sends = 0;
  }
  // the scene's attach (scene_attach): this channel's request with the panel's, from the frame it has just loaded
  attach() {
    const { width, height, crop: [x, y] } = this.s.lab.img, w = Math.min(width, Math.floor((height * 4) / 3) & ~1);
    this.source = { size: [w, height], crop: [x + (((width - w) >> 1) & ~1), y] };                  // its middle 4:3 part
    this.due = true;
    this.sync();
  }
  // Called at a step's end (CamApp.pump), where the harness may call the firmware
  sync() {
    const { s } = this, { lab } = s;
    if (!(lab.sim.u32(OPENED_WORD) & HDMI_MASK) || !lab.line_ns.has('hdmi')) { this.closed(); return; }
    if (!this.due || s.lv === null || !s.scene?.liveview || s.through_off || s.opts.mutant === 'hdmi-no-view') return;
    this.due = false;
    if (this.start !== null && lab.sim.u32(IMG_STATE + IMG_STATE_STRIDE * HDMI_CHANNEL) === this.start) return;     // it still holds it
    lab.through_permit('hdmi', 1);
    const { crop, size } = this.source;
    const th = lab.live_view('hdmi', ThRequest.scaled(HDMI_TYPE, s.lv.address, crop, size, VIEW.size, VIEW.at));
    if (th.img0 !== th.start) throw new FirmwareError(`S-SCENE on HDMI: the TH API left img[0] = ${hex8(th.img0)}, not the request's start ${hex8(th.start)}`);
    this.start = th.start;
    this.sends += 1;
  }
  closed() {
    this.due = true;
    if (this.start === null) return;
    const { lab } = this.s;
    this.start = null;
    lab.img_attach.delete(HDMI_CHANNEL);
    if (lab.sim.u32(PERMIT_WORD) & HDMI_TYPE) lab.through_permit('hdmi', 0);
  }
}
