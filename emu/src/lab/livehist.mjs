// The histograms the GUI asks the camera application for, where S-TRAACK answers its transactions (control camapp 1 and
// 2; docs/hle-gaps/4.2.md 4.2.15). With the application's components native (camapp 3) CapHis runs the VSC's histogram
// unit instead (src/dev/vsccompose.mjs histMeasure), whose count and scale these share.
// The addresses are src/fw/facts.mjs shootHistogram's and the doc's.
//   the event   OlyHfwOpeShoot::getHistogramData sends the transaction SHOOT_HIST.event with the caller's struct at
//               +32 and a kind at +36: 0 the shooting screens', 1 another view's, whose struct is not read and which
//               stays unanswered (?)
//   the struct  CapHis_HistogramFacade::getHistogramData fills it (D): four blocks of 1028 bytes {u32 on, 128 u32,
//               128 u32}, the first the luminance's: the main area's series and the second area's. The live view turns
//               on the first alone (X, E143 camapp 3: the other three keep the caller's stack)
//   the bins    CapHis's request (D, E143 and E122): 128 bins over the picture's rectangle on the display, scaled to a
//               sum of 1024, at most 64 a bin, and over an eighth of it each way in the view's middle, scaled to 128.
//               (Where a getter answers 1 the second area follows the subject's frame: not followed here, I)
//   no picture  with IMG1 off the drivers give 64 in bin 5 and 0 elsewhere (SHOOT_HIST.off, D on 16 bodies, X on
//               E143); E118's, E120's and E122's have no such code: 0 (I)
//   the box     on the bodies whose GUI sends the columns to OSD_DRAW_CPU2 (SHOOT_HIST.osd) the task's own code for the
//               request, its check and its columns, called on the GUI's time (osd_draw); CPU 2 does not run there, or
//               does not get the request (cpu2.mjs osd_route)
import { fact } from '../fw/model.mjs';
import { SHOOT_HIST_E143 } from '../fw/facts-const.mjs';
import { BOARD } from '../fw/board.mjs';
import { histCounts, histBins, histFactor } from '../dev/vsccompose.mjs';
import { runtime } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import * as D from './display.mjs';

export const SHOOT_HIST = fact('shoot_hist', SHOOT_HIST_E143);
export const LIVE = { bins: 128, clip: 64, main: 1024, second: 128, off_bin: 5 };
// the request's fields read here: the two series' pointers, the count a full column stands for and the bins' (D)
const REQ = { series: [12, 16], scale: 20, count: 24 };
const STRUCT_AT = 32, KIND_AT = 36, KIND_SHOOTING = 0;

// The two series of the picture on IMG1 of the session's display, [main, second]: the scene's frame of now, counted as
// the compositor puts it on the output; without a live view, or with IMG1 off, the driver's own
export function live_series(s) {
  const off = () => {
    const b = new Array(LIVE.bins).fill(0);
    b[LIVE.off_bin] = SHOOT_HIST.off ?? 0;
    return [b, [...b]];
  };
  const { lab, lv } = s, vsc = lab.sim.m.devices.vsc;
  if (!s.scene?.liveview || lv === null || lv.device !== s.device) return off();
  s.scene_frame(true);
  // (kind 3: a GUI redraw takes IMG1 off and the lab's attach comes back at the next composite, S-K3IMG)
  const pl = vsc.img1(D.DEVICE[lv.device].channel, BOARD.vsc.kind !== 3);
  if (pl === null) return off();
  const w = pl.w >> 3, h = pl.h >> 3, x = (pl.vw >> 1) - (w >> 1) - pl.x0, y = (pl.vh >> 1) - (h >> 1) - pl.y0;
  if (x < 0 || y < 0 || x + w > pl.w || y + h > pl.h) {
    const area = `${w} x ${h} at ${x}, ${y}`;
    throw new FirmwareError(`S-TRAACK: the histogram's second area ${area} is not in ${pl.w} x ${pl.h}`);
  }
  const series = (area, sum) => histBins(histCounts(vsc.bus, pl, area, 0, LIVE.bins),
    histFactor(sum, area[2], area[3]), LIVE.clip);
  return [series([0, 0, pl.w, pl.h], LIVE.main), series([x, y, w, h], LIVE.second)];
}

export class LiveHist {
  constructor(session) {
    this.s = session; this.lab = session.lab;
    this.answers = 0; this.unanswered = 0; this.drawn = 0; this.unfilled = 0;
    this.last = null;                  // the last answer's [main, second]
  }
  // the transaction request req of id: whether it was the histogram's and is answered
  answer(id, req) {
    if (id !== SHOOT_HIST.event || this.s.opts.mutant === 'hist-unfilled') return false;
    const out = this.lab.sim.u32(req + STRUCT_AT) >>> 0;
    if (!out) return false;            // (the event as the application makes it to take its handler back, X)
    if (this.lab.sim.u32(req + KIND_AT) !== KIND_SHOOTING) { this.unanswered += 1; return false; }
    this.last = live_series(this.s);
    this.lab.sim.write(out, pack(`<I${2 * LIVE.bins}I`, 1, ...this.last[0], ...this.last[1]));
    this.answers += 1;
    return true;
  }
  // OSD_DRAW_CPU2's queue id, null on a body without the task's code
  get osd_queue() {
    if (!SHOOT_HIST.osd) return null;
    const b = this.lab.sim.read(SHOOT_HIST.osd.queue_word, 2);
    return b[0] | b[1] << 8;
  }
  // the GUI's synchronous send of command 1 with the request req: the task's own check, then its columns. False, with
  // nothing drawn, where a bin is above the request's scale: a series nothing filled (the kind 1 above), whose columns
  // would run out of the box and the plane
  osd_draw(req) {
    const { lab } = this, { check, draw, done, series, masks } = SHOOT_HIST.osd;
    const slot = [D.TASK_CALLERS[lab.depth], D.TASK_STACKS[lab.depth]];
    if (!slot[0]) throw new FirmwareError('S-MODACK: OSD_DRAW_CPU2: no free nested-run slot');
    const bad = lab.call(check, { a0: req }, null, null, 20000, null, slot).d0 & 0xFFFF;
    if (bad) throw new FirmwareError(`S-MODACK: OSD_DRAW_CPU2 refuses the request ${h8(req)}: ${bad}`);
    const u32 = (at) => lab.sim.u32(at) >>> 0, q = lab.sim.read(req + REQ.count, 2), n = q[0] | q[1] << 8;
    const scale = u32(req + REQ.scale);
    for (const at of REQ.series) {
      const from = u32(req + at);
      for (let i = 0; i < n; i++) if (u32(from + 4 * i) > scale) { this.unfilled += 1; return false; }
    }
    const sp = slot[1] - OSD_FRAME;
    lab.sim.write(sp + 16, pack('<I', req));
    lab.sim.write(sp + masks, pack('<I', sp + 104));
    lab.sim.write(sp + series, pack('<I', sp + 108));
    lab.call(draw, null, null, [0, OSD_FRAME], OSD_LIMIT, new Set([runtime(done)]), slot);
    this.drawn += 1;
    return true;
  }
}
// the draw's part of the task's frame (its slots up to (132,sp)) and the return address above it; a request of 128
// columns of 255 rows is some 700,000 instructions
const OSD_FRAME = 136, OSD_LIMIT = 5000000;
