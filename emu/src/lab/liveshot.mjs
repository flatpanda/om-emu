// S-RELSEQ's LIVE TIME and LIVE COMP under control camapp 1 (camapp.mjs release_start; docs/model-survey.md finding
// 208): the exposure held open between two presses, and what the application's screen reads of it meanwhile. The order
// is that of E143's own sequence under control camapp 3 (X, docs/hle-gaps/4.3.md 4.3.86); the places are each body's
// (src/fw/facts-live.mjs liveBulb):
//   LIVE TIME  S2 down opens it and its going up changes nothing; the next S2 down ends it, or MODE_BULB_LIMITTER's
//              minutes do; one file, whose ExposureTime is the time it was open (camapp.mjs bulb_end). A half press
//              meanwhile is a readout: no focus, the display count one up (X)
//   LIVE COMP  a first S2 prepares it: one exposure of MODE_COMPOSITE_TIME and its noise reduction, no picture, then
//              the function state "ready" (the screen's "Ready for composite shooting"). The next S2 starts the series.
//              With MODE_NR off there is nothing to prepare: the first S2 starts it (facts-live.mjs). The merge of its
//              second frame with its first is not modelled here and ends the session by name (E143, E146 and E147
//              have it, S-LIVECOMP)
//   both       CBS_UPDATE_LIVEBULB each 500 ms of the exposure, at which the GUI reads the running time and the count
//              from TAKE's two getters, answered here while it is open; the attribute words as the sequence parts leave
//              them in an exposure (E143 and E144 under control camapp 3, X), put back at its end
import { pack } from '../util/bytes.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { liveBulb } from '../fw/facts-live.mjs';
import { settingIds } from './drive.mjs';
import { FirmwareError } from './errors.mjs';

// UPDATE_LIVEBULB's interval, and the running time's step (X, E143: 253 from TAKE's event each 500 ms of the exposure)
const STEP_MS = 500;
// The attribute words in an exposure held open: 1, 0, 0, 0x18 at rest and 0x10004f, 6, 0, 0x1c open; 0x14004f in the
// dark frame (X, E143; E144 the same but for the dark frame, which it was not seen in). isLiveBulbShooting asks word 1
// for 4 and word 0 for no 0x100; word 0's 2 makes the application refuse a setting's change (D, facts-live.mjs)
const OPEN = [0x10004f, 6, 0, 4], DARK = 0x40000;
// The properties of MODE_LIVE_BULB_CNT, the most readouts the screen counts to, of MODE_COMPOSITE_TIME, of
// MODE_BULB_LIMITTER, in minutes, and of MODE_NR, whose 0 is off (E143 settings 1831, 646, 173 and 35)
const LIVE_COUNT = 55073, FRAME_TIME = 60874, BULB_LIMIT = 39586, NOISE_REDUCTION = 33857;
// MODE_COMPOSITE_TIME's value v in ms: 2^(-v / 256) s (D: 256 is 1/2 s and -1536 60 s; the camera takes the nominal
// time from a table, 625 ms for this 631 and 60 s for 64)
export const frameTime = (v) => 1000 * 2 ** (-v / 256);

export class LiveShot {
  constructor(camapp) {
    this.ca = camapp;
    this.lab = camapp.s.lab;
    this.f = ruleOf(this.lab.image, 'liveBulb', () => liveBulb(this.lab.image));
    this.cbs = this.f.cbs;
    // { kind: 'time' | 'prepare' | 'series', t0, next, limit (lab ns), steps, count, most, frame_ms, words }, or null
    this.open = null;
    this.left = false;         // the shooting service has ended (PLAY) since the last tick
    for (const [fn, value] of [[this.f.time, () => STEP_MS * this.open.steps], [this.f.count, () => this.open.count]]) {
      this.lab.hook(fn, (h, r) => {
        if (this.open) h.finish(r, { d0: value() }); else this.lab.passthrough(r);
      }, 'S-RELSEQ (running time)');
    }
  }
  setting(property) {
    const id = (this.ids ??= settingIds(this.lab.image))(property);
    if (id === null) throw new FirmwareError(`S-RELSEQ: no setting of the property ${property} (LIVE TIME, LIVE COMP)`);
    return (this.lab.get(id) << 16) >> 16;
  }
  attr(k) { return this.f.attrs + 4 * k; }
  get ready_at() { return this.f.funcs + 4 * this.f.ready; }
  get ready() { return this.lab.sim.u32(this.ready_at) === 1; }
  set ready(on) { this.lab.sim.write(this.ready_at, pack('<I', on ? 1 : 0)); }
  // an exposure opens at the release's START_EXPOSE
  start(name) {
    const comp = name === 'LIVE COMP', { lab, ca } = this, t0 = lab.lab_time(), sim = lab.sim;
    const minutes = comp ? null : this.setting(BULB_LIMIT);
    if (!comp && !(minutes > 0)) throw new FirmwareError(`S-RELSEQ: a LIVE TIME shot with the bulb limit ${minutes}`);
    const prepared = comp && (this.ready || (this.setting(NOISE_REDUCTION) === 0 && ca.s.opts.mutant !== 'comp-prepare'));
    const kind = !comp ? 'time' : prepared ? 'series' : 'prepare', most = comp ? 0 : this.setting(LIVE_COUNT);
    const frame_ms = comp ? frameTime(this.setting(FRAME_TIME)) : null, limit = comp ? null : t0 + minutes * 60e9;
    const words = OPEN.map((_, k) => sim.u32(this.attr(k)) >>> 0);
    this.open = { kind, t0, next: t0 + STEP_MS * 1e6, limit, steps: 0, count: 0, most, frame_ms, words };
    OPEN.forEach((bits, k) => sim.write(this.attr(k), pack('<I', (words[k] | bits) >>> 0)));
    ca.bulb = t0;
    ca.log.push(['cbs', kind === 'time' ? `LIVE TIME: open until S2 goes down again, ${minutes} min at the most`
      : `LIVE COMP: ${kind === 'series' ? 'the series starts' : 'the preparation'}, ${Math.round(frame_ms)} ms a frame`]);
    if (kind !== 'prepare') return;
    sim.write(this.attr(0), pack('<I', (sim.u32(this.attr(0)) | DARK) >>> 0));
    ca.post_all([['NR_EXPOSE', 0]], false);
  }
  // the exposure is over: the words as they were
  close() {
    this.open.words.forEach((v, k) => this.lab.sim.write(this.attr(k), pack('<I', v)));
    this.open = null;
    this.ca.bulb = null;
  }
  // the shutter keys that went down in an open exposure: none focuses or releases
  key(downs) {
    const o = this.open, { ca } = this;
    if (!downs.length) return;
    const where = o.kind === 'time' ? "LIVE TIME's exposure" : `LIVE COMP's ${o.kind}`;
    ca.log.push(['cbs', `${downs.join(', ')} down in ${where}: no focus, no release`]);
    if (o.kind === 'series' && downs.includes('s2')) this.refuse("the series' end");
    if (o.kind !== 'time') return;
    if (downs.includes('s2')) { ca.bulb_end(); return; }
    o.count = Math.min(o.count + 1, o.most);                                          // a readout
    this.update();
  }
  // the series ends here by name (E143, E146 and E147 have its merge, docs/hle-gaps/4.3.md 4.3.107)
  refuse(what) {
    const o = this.open, frames = Math.floor((this.lab.lab_time() - o.t0) / 1e6 / o.frame_ms);
    const asked = `asked after frame ${frames} of ${Math.round(o.frame_ms)} ms`;
    throw new FirmwareError(`S-RELSEQ: LIVE COMP: ${what} is not modelled: ${asked}`);
  }
  update() { if (this.ca.s.opts.mutant !== 'no-liveupdate') this.ca.post_all([['UPDATE_LIVEBULB', 0]], false); }
  // camapp.mjs tick
  tick() {
    const now = this.lab.lab_time(), o = this.open;
    if (!o) {
      // the prepared state goes at PLAY and with another shutter mode, and stays at INFO and S1 (X, E143, whose own goes
      // at MENU too)
      const left = this.left;
      this.left = false;
      if (!this.ready || (!left && this.ca.open_exposure()?.kind === 'LIVE COMP')) return;
      this.ready = false;
      const why = left ? "the shooting service's end" : 'another shutter mode';
      this.ca.log.push(['cbs', `LIVE COMP: the preparation is given up (${why})`]);
      return;
    }
    if (o.kind === 'prepare') {
      if (now < o.t0 + 2e6 * o.frame_ms) return;                                      // the frame and its dark frame
      this.close();
      this.ready = true;
      this.left = false;
      const ends = ['NR_UPDATE', 'END_NR_EXPOSE', 'END_EXPOSE', 'START_THROUGH_IMAGE_PROCESS', 'END_SHOOTING_PICTURE'];
      this.ca.post_all(ends.map((name) => [name, 0]), false);
      return;
    }
    if (o.limit !== null && now >= o.limit) {
      this.ca.log.push(['cbs', 'the bulb limit ends LIVE TIME']);
      this.ca.bulb_end();
      return;
    }
    if (now >= o.next) {
      while (o.next <= now) { o.next += STEP_MS * 1e6; o.steps += 1; }
      this.update();
    }
    if (o.kind === 'series' && now >= o.t0 + 2e6 * o.frame_ms) this.refuse("the merge of the series' frames");
  }
}
