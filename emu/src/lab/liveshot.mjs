// S-RELSEQ's LIVE TIME and LIVE COMP under control camapp 1 (camapp.mjs release_start; docs/model-survey.md finding
// 208 and 217): the exposure held open between two presses, what the application's screen reads of it meanwhile, and
// the picture that grows on the live view and becomes the file. The order
// is that of E143's own sequence under control camapp 3 (X, docs/hle-gaps/4.3.md 4.3.86); the places are each body's
// (src/fw/facts-live.mjs liveBulb):
//   LIVE TIME  S2 down opens it and its going up changes nothing; the next S2 down ends it, or MODE_BULB_LIMITTER's
//              minutes do; one file, whose ExposureTime is the time it was open (camapp.mjs bulb_end). A half press
//              meanwhile is a readout: no focus, the display count one up (X), and the light since the one before is
//              added to the picture shown. The file has all of it (S-LIVEEXP, A-LIVEEXP-1)
//   LIVE COMP  a first S2 prepares it: one exposure of MODE_COMPOSITE_TIME and its noise reduction, no picture, then
//   LIVE COMP  a first S2 prepares it: one dark frame of MODE_COMPOSITE_TIME (E143's request under control camapp 3,
//              X; on the other bodies I; docs/hle-gaps/4.3.md 4.3.119), no picture, then the function state "ready"
//              (the screen's "Ready for composite shooting"). The next S2 starts the series. With MODE_NR off there
//              is nothing to prepare: the first S2 starts it (facts-live.mjs). Each frame from
//              and counted. The next S2, or MODE_COMPOSITE_LIMITER's minutes, ends it: the frame under way is dropped,
//              a dark frame of the frame time follows (none with MODE_NR off), then the file, whose ExposureTime is one
//              frame's. With fewer than two frames there is no picture. The state "ready" is gone after it (all X)
//   both       CBS_UPDATE_LIVEBULB each 500 ms of the exposure, at which the GUI reads the running time and the count
//              from TAKE's two getters, answered here while it is open; the attribute words as the sequence parts leave
//              them in an exposure (E143 and E144 under control camapp 3, X), put back at its end
// Under control camapp 3 the application's own sequence does this on TAKE's events: TakeLive below (finding 214)
import { pack } from '../util/bytes.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { liveBulb } from '../fw/facts-live.mjs';
import { RAW_MAX, WB_ONE } from '../dev/imgraw.mjs';
import { settingIds } from './drive.mjs';
import { FirmwareError } from './errors.mjs';
import { STATE_READ } from './mec.mjs';
import { COMMON_BLACK, addedRaw, brightestRaw, rawPicture, sceneRaw } from './rawscene.mjs';
import { rawView } from './scene.mjs';

// UPDATE_LIVEBULB's interval, and the running time's step (X, E143: 253 from TAKE's event each 500 ms of the exposure)
const STEP_MS = 500;
// The attribute words in an exposure held open: 1, 0, 0, 0x18 at rest and 0x10004f, 6, 0, 0x1c open; 0x14004f in the
// dark frame, word 3 0x18 in LIVE COMP's preparation (X, E143; E144 the same but for the dark frame, which it was not
// seen in). isLiveBulbShooting asks word 1 for 4 and word 0 for no 0x100; word 0's 2 makes the application refuse a
// setting's change (D, facts-live.mjs)
const OPEN = [0x10004f, 6, 0, 4], DARK = 0x40000;
// The properties of MODE_LIVE_BULB_CNT, the most readouts the screen counts to, of MODE_COMPOSITE_TIME, of
// MODE_BULB_LIMITTER and MODE_COMPOSITE_LIMITER, in minutes, and of MODE_NR, whose 0 is off (E143 settings 1831, 646,
// 173, 859 and 35); the camera state of the exposure plan's Tv
const LIVE_COUNT = 55073, FRAME_TIME = 60874, BULB_LIMIT = 39586, COMP_LIMIT = 36306, NOISE_REDUCTION = 33857, PLAN_TV = 41002;
// The levels of the lab's Bayer frames of a live exposure (as rec.mjs still_raw's): light after the white balance
const LEVELS = { black: COMMON_BLACK / 4, white: RAW_MAX, wb: Array(4).fill(WB_ONE) };
// the application's states with a menu on the screen
const MENU_STATE = /^SS_MENU/;
// MODE_COMPOSITE_TIME's value v in ms: 2^(-v / 256) s (D: 256 is 1/2 s and -1536 60 s; the camera takes the nominal
// time from a table, 625 ms for this 631 and 60 s for 64)
export const frameTime = (v) => 1000 * 2 ** (-v / 256);

// the value of the property's setting; x: a LiveShot or a TakeLive
function liveSetting(x, property) {
  const id = (x.ids ??= settingIds(x.lab.image))(property);
  if (id === null) throw new FirmwareError(`no setting of the property ${property} (LIVE TIME, LIVE COMP)`);
  return (x.lab.get(id) << 16) >> 16;
}

// LIVE COMP's frame time in ms. In M it is MODE_COMPOSITE_TIME; in a mode that sets the exposure itself (AP's LIVE COMP
// and the scene modes') the exposure plan's Tv, as TAKE's own function reads it there (D, docs/model-survey.md finding 217)
export function compTime(x, plan) {
  if (!plan || x.ca.s.opts.mutant === 'comp-setting') return frameTime(liveSetting(x, FRAME_TIME));
  return frameTime((x.lab.call(STATE_READ, { d0: PLAN_TV, d1: 0, a0: 0 }, null, null, 200000).d0 << 16) >> 16);
}

// The picture of a live exposure so far (S-LIVEEXP, S-LIVECOMP; docs/model-survey.md finding 217), as a Bayer frame of the
// lab's own: under control camapp 1 TAKE allocates no shot, so there is no buffer of the camera's to fill. Each frame is
// the scene over its own part of the exposure (play.mjs scene_span, A-LIVEEXP-1), at the picture's size, with the
// sensor's noise. LIVE COMP keeps the brightest of its frames at each pixel (A-LIVECOMP-1), LIVE TIME their sum
class LivePicture {
  constructor(ca, comp) {
    const { s } = ca, [w, h] = s.picture_frame(null);
    Object.assign(this, { s, comp, release: ca.release, view: ca.views.get(ca.release), n: 0, raw: null, size: [w, h] });
    this.G = { stride: 10 * Math.ceil(w / 5), width: 2 * w, height: 2 * h, crop: [2 * w, 2 * h] };
  }
  // null without the live view, whose scene the pictures are of
  static of(ca, comp) { return ca.s.scene?.liveview && ca.views.get(ca.release) ? new LivePicture(ca, comp) : null; }
  // the scene from one lab time to another; a flash fires at the exposure's start
  add(from, to) {
    const { s, view, n } = this, span = s.scene_span(from, to, view.capture, this.release + n / (n + 1), n === 0 ? view.scene.flash ?? null : null);
    if (span === null) return;
    const bare = rawView(span), frame = sceneRaw(s.picture_frame(bare.view, this.size), this.G, LEVELS, bare.noise && { ...bare.noise, balanced: true });
    const alone = this.raw === null || s.opts.mutant === 'livecomp-last';                 // (the mutant: the new frame alone)
    this.raw = alone ? frame : this.comp ? brightestRaw([this.raw, frame]) : addedRaw([this.raw, frame], LEVELS.black);
    this.n += 1;
    this.made = null;
    const used = s.storage?.rec?.ran;
    for (const name of ['S-LIVEEXP', 'A-LIVEEXP-1', 'A-RAWSCENE-1', ...(this.comp && n ? ['S-LIVECOMP', 'A-LIVECOMP-1'] : [])]) used?.add(name);
  }
  get picture() { return this.made ??= rawPicture(this.raw, this.G, this.size, LEVELS); }
  show() { if (this.raw) this.s.scene_liveexp(this.picture); }
  // the release's picture: the file's, the playback's and the rec view's
  keep(ca) {
    if (!this.raw) return;
    ca.views.set(this.release, { ...this.view, picture: this.picture });
    const [w, h] = this.s.lv_frame();
    this.s.capture_frame = this.s.fit_frame(this.picture, { crop: [0, 0], src: [w, h] });
  }
}

export class LiveShot {
  constructor(camapp) {
    this.ca = camapp;
    this.lab = camapp.s.lab;
    this.f = ruleOf(this.lab.image, 'liveBulb', () => liveBulb(this.lab.image));
    this.cbs = this.f.cbs;
    // { kind: 'time' | 'prepare' | 'series' | 'dark', t0, next, limit (lab ns), steps, count, most, frame_ms, frames: the
    // whole ones so far, words, picture: a LivePicture, null before its first frame }, or null
    this.open = null;
    this.left = false;         // the shooting service has ended (PLAY) since the last tick
    for (const [fn, value] of [[this.f.time, () => STEP_MS * this.open.steps], [this.f.count, () => this.open.count]]) {
      this.lab.hook(fn, (h, r) => {
        if (this.open) h.finish(r, { d0: value() }); else this.lab.passthrough(r);
      }, 'S-RELSEQ (running time)');
    }
  }
  setting(property) { return liveSetting(this, property); }
  attr(k) { return this.f.attrs + 4 * k; }
  get ready_at() { return this.f.funcs + 4 * this.f.ready; }
  get ready() { return this.lab.sim.u32(this.ready_at) === 1; }
  set ready(on) { this.lab.sim.write(this.ready_at, pack('<I', on ? 1 : 0)); }
  // an exposure opens at the release's START_EXPOSE; plan: its mode sets the exposure (drive.mjs openExposure)
  start(name, plan = false) {
    const comp = name === 'LIVE COMP', { lab, ca } = this, frame_ms = comp ? compTime(this, plan) : null, t0 = lab.lab_time(), sim = lab.sim;
    const minutes = this.setting(comp ? COMP_LIMIT : BULB_LIMIT);
    if (!(minutes > 0)) throw new FirmwareError(`S-RELSEQ: a ${name} shot with the ${comp ? 'composite' : 'bulb'} limit ${minutes}`);
    const prepared = comp && (this.ready || (this.setting(NOISE_REDUCTION) === 0 && ca.s.opts.mutant !== 'comp-prepare'));
    const kind = !comp ? 'time' : prepared ? 'series' : 'prepare', most = comp ? 0 : this.setting(LIVE_COUNT);
    const limit = kind === 'prepare' ? null : t0 + minutes * 60e9;
    const words = OPEN.map((_, k) => sim.u32(this.attr(k)) >>> 0);
    this.open = { kind, t0, next: t0 + STEP_MS * 1e6, limit, steps: 0, count: 0, most, frame_ms, frames: 0, read: t0, words, picture: null };
    OPEN.forEach((bits, k) => sim.write(this.attr(k), pack('<I', (words[k] | (k === 3 && kind === 'prepare' ? 0 : bits)) >>> 0)));
    ca.bulb = t0;
    ca.log.push(['cbs', kind === 'time' ? `LIVE TIME: open until S2 goes down again, ${minutes} min at the most`
      : `LIVE COMP: ${kind === 'series' ? 'the series starts' : 'the preparation'}, ${Math.round(frame_ms)} ms a frame`]);
    if (kind !== 'prepare') return;
    this.dark();
    ca.post_all([['NR_EXPOSE', 0]], false);
  }
  dark() { this.lab.sim.write(this.attr(0), pack('<I', (this.lab.sim.u32(this.attr(0)) | DARK) >>> 0)); }
  // the scene from the last readout to a lab time, into the picture. (The release's view of the scene comes after its
  // start, play.mjs scene_key)
  readout(to) {
    const o = this.open;
    o.picture ??= LivePicture.of(this.ca, o.kind === 'series');
    o.picture?.add(o.read, to);
    o.read = to;
  }
  // the exposure is over: the words as they were, the live view back
  close() {
    const { words, picture } = this.open;
    words.forEach((v, k) => this.lab.sim.write(this.attr(k), pack('<I', v)));
    this.open = null;
    this.ca.bulb = null;
    if (picture) this.ca.s.scene_liveexp(null);
  }
  // LIVE TIME ends: the light since the last readout, and the whole as the release's picture (camapp.mjs bulb_end)
  finish() {
    if (this.open.kind === 'time') { this.readout(this.lab.lab_time()); this.open.picture?.keep(this.ca); }
    this.close();
  }
  // the shutter keys that went down in an open exposure: none focuses or releases (nor does S-SCENE: camapp.mjs
  // keys_refused)
  key(downs) {
    const o = this.open, { ca } = this;
    if (!downs.length) return;
    const where = o.kind === 'time' ? "LIVE TIME's exposure" : `LIVE COMP's ${o.kind}`;
    ca.log.push(['cbs', `${downs.join(', ')} down in ${where}: no focus, no release`]);
    if (o.kind === 'series' && downs.includes('s2')) this.stop('S2 down');
    if (o.kind !== 'time') return;
    if (downs.includes('s2')) { ca.bulb_end(); return; }
    o.count = Math.min(o.count + 1, o.most);                                          // a readout
    this.readout(this.lab.lab_time());
    o.picture?.show();
    this.update();
  }
  // LIVE COMP's series ends: the frame under way is dropped; a dark frame first where MODE_NR is on
  stop(why) {
    const o = this.open, { ca } = this, now = this.lab.lab_time(), few = o.frames < 2;
    ca.log.push(['cbs', `LIVE COMP: ${why}: the series ends with ${o.frames} frame(s)${few ? ', no picture' : ''}`]);
    ca.shutter_sound?.close(now);
    if (few) { this.done(['NR_UPDATE'], false); return; }
    if (this.setting(NOISE_REDUCTION) === 0) { this.done(['NR_EXPOSE', 'END_NR_EXPOSE']); return; }
    Object.assign(o, { kind: 'dark', limit: null, t0: now });
    this.dark();
    ca.post_all([['NR_EXPOSE', 0]], false);
  }
  // ... and is over: the callbacks, the file at the last of them, no rec view (X, E143); before: those that come first
  done(before, picture = true) {
    const o = this.open, { ca } = this, view = ca.views.get(ca.release);
    if (picture && view) view.capture.shutter_s = o.frame_ms / 1000;
    if (picture) o.picture?.keep(ca);
    this.close();
    this.ready = false;
    ca.held_ms = Math.round(o.frame_ms);
    const ends = [...before, 'END_EXPOSE', 'START_THROUGH_IMAGE_PROCESS', 'END_SHOOTING_PICTURE'];
    try { ca.post_all(ends.map((name) => [name, 0]), picture); } finally { ca.held_ms = null; }
  }
  update() { if (this.ca.s.opts.mutant !== 'no-liveupdate') this.ca.post_all([['UPDATE_LIVEBULB', 0]], false); }
  // camapp.mjs tick
  tick() {
    const now = this.lab.lab_time(), o = this.open;
    if (!o) {
      // the prepared state goes at PLAY, at MENU and with another shutter mode, and stays at INFO and S1 (X, E143)
      const left = this.left;
      this.left = false;
      if (!this.ready) return;
      const menu = MENU_STATE.test(this.lab.state_names?.get(this.lab.state()) ?? '') && this.ca.s.opts.mutant !== 'comp-menu';
      if (!left && !menu && this.ca.open_exposure()?.kind === 'LIVE COMP') return;
      this.ready = false;
      const why = left ? "the shooting service's end" : menu ? 'the menu' : 'another shutter mode';
      this.ca.log.push(['cbs', `LIVE COMP: the preparation is given up (${why})`]);
      return;
    }
    if (o.kind === 'prepare') {
      if (now < o.t0 + 1e6 * o.frame_ms) return;                                      // the dark frame alone (4.3.119; I but on E143)
      this.ca.shutter_sound?.close(o.t0 + 1e6 * o.frame_ms);                          // S-SHUTTERSND
      this.close();
      this.ready = true;
      this.left = false;
      const ends = ['NR_UPDATE', 'END_NR_EXPOSE', 'END_EXPOSE', 'START_THROUGH_IMAGE_PROCESS', 'END_SHOOTING_PICTURE'];
      this.ca.post_all(ends.map((name) => [name, 0]), false);
      return;
    }
    if (o.kind === 'dark') { if (now >= o.t0 + 1e6 * o.frame_ms) this.done(['NR_UPDATE', 'END_NR_EXPOSE']); return; }
    let update = o.kind === 'series' && this.frames(now);
    if (o.limit !== null && now >= o.limit) {
      if (o.kind === 'series') { this.stop('the limit'); return; }
      this.ca.log.push(['cbs', 'the bulb limit ends LIVE TIME']);
      this.ca.bulb_end();
      return;
    }
    if (now >= o.next) {
      while (o.next <= now) { o.next += STEP_MS * 1e6; o.steps += 1; }
      update = true;
    }
    if (update) this.update();
  }
  // the series' frames that have ended by now; whether a merge is shown: the second frame's and each second one's after
  // it, as the merge's record has TAKE count and show it (D, docs/model-survey.md finding 217; X, E143)
  frames(now) {
    const o = this.open, end = () => o.t0 + (o.frames + 1) * 1e6 * o.frame_ms;
    let shown = false;
    while (end() <= now && end() <= o.limit) {
      this.readout(end());
      o.frames += 1;
      if (o.frames & 1) continue;
      o.count += 1;
      shown = true;
    }
    if (shown) o.picture?.show();
    return shown;
  }
}

// S-TAKEPIC's exposure held open on a body before the OM-1 under control camapp 3, whose TAKE_MAIN the lab does not run
// (camapp.mjs takepic_open_run, BULB, LIVE TIME and LIVE COMP; docs/model-survey.md finding 214): TAKE's module events
// while it is open, on which the application's own sequence posts its callbacks, and the two getters' words. E143 posts
// them in this order natively (X); E144's senders are D:
//   0x04080039  the running time is 500 ms on (E144 0x5029e3ac, 0x5029f900; LIVE COMP's 0x50299490)
//   0x0408003a  a readout is done, the count one up (0x5029fbb5, 0x50299e3a): LIVE TIME's at the application's command
//               19, a half press, and one at each frame of LIVE COMP's series
//   0x04080037  a dark frame follows (LIVE COMP's preparation, with the start), 0x0408003c it is over
// The times: the preparation is two frame times (that the second is the dark frame's is I), as LiveShot's
const TAKE_EVENT = { done: 0x04080034, time: 0x04080039, readout: 0x0408003a, dark: 0x04080037, dark_over: 0x0408003c };
export class TakeLive {
  constructor(camapp) {
    this.ca = camapp;
    this.lab = camapp.s.lab;
    this.f = ruleOf(this.lab.image, 'liveBulb', () => liveBulb(this.lab.image));
    for (const [fn, value] of [[this.f.time, () => STEP_MS * this.steps], [this.f.count, () => this.count]]) {
      this.lab.hook(fn, (h, r) => h.finish(r, { d0: value() }), 'S-TAKEPIC (running time)');
    }
  }
  // the release's exposure of this kind (drive.mjs openExposure); its time and count stay until the next (X, E143)
  // prepares: LIVE COMP's first press, which its request says (camapp.mjs READY_COMP); plan: as LiveShot's start
  start(kind, prepares, plan = false) {
    this.kind = kind;
    this.steps = 0;
    this.count = 0;
    this.from = null;
    this.exposed = 0;
    this.prepares = prepares;
    this.frame_ms = kind === 'LIVE COMP' ? compTime(this, plan) : null;
    return this;
  }
  // how long LIVE COMP's is open by itself
  ms() { return this.prepares ? 2 * this.frame_ms : Infinity; }
  open(now) {
    this.from = now;
    if (this.prepares) this.ca.takepic_event(TAKE_EVENT.dark);
  }
  // the events due up to the lab time now
  tick(now) {
    if (this.from === null || this.prepares) return;
    const ms = (now - this.from) / 1e6, series = this.kind === 'LIVE COMP', had = this.steps + this.count;
    for (;;) {
      const step = STEP_MS * (this.steps + 1), frame = series ? this.frame_ms * (this.count + 1) : Infinity;
      if (Math.min(step, frame) > ms) break;
      if (step <= frame) {
        this.steps += 1;
        if (this.ca.s.opts.mutant !== 'no-liveupdate') this.ca.takepic_event(TAKE_EVENT.time);
      } else if (this.count === 1) this.refuse("the merge of the series' frames", 2);
      else { this.count += 1; this.ca.takepic_event(TAKE_EVENT.readout); }
    }
    if (this.steps + this.count !== had) this.ca.pump();
  }
  // LIVE TIME's dark frame, as long as it was open, unless MODE_NR is off: E144's test takes it at the shutter word
  // 0x8000, BULB's and LIVE TIME's (0x502a647d..0x502a6585, 0x502a39a8..0x502a39d3; D), and E143's runs have it at AUTO and not
  // at OFF (X). BULB's is not taken here (docs/model-survey.md finding 214, Open). True with it started: the exposure is
  // over, its picture is taken at the dark frame's end.
  // With S2 still down at that end E130's and E142's applications open another exposure, which stays open with no key
  // down until the next press (X; not E133, E134, E137, E139, E140, E144 or E148). It is their own request: as the
  // release ends, 0x5093af19 (E142, from 0x50928a04) reads the two shutter keys, both down, and marks the next release
  // (0x5093af71, 0x5093af36), whose take-ready follows (X). E140 has the same function and does not come there with S2
  // down (X; why is ?)
  dark_frame(due) {
    if (this.kind !== 'LIVE TIME' || this.exposed || liveSetting(this, NOISE_REDUCTION) === 0 || this.ca.s.opts.mutant === 'live-no-dark') return false;
    this.exposed = due;
    this.from = null;
    this.ca.takepic_due = due + (due - this.ca.takepic_from);
    this.ca.takepic_event(TAKE_EVENT.done);
    this.ca.takepic_event(TAKE_EVENT.dark);
    this.ca.log.push(['takerdy', `LIVE TIME: open ${Math.round((due - this.ca.takepic_from) / 1e6)} ms, its dark frame next (S-TAKEPIC)`]);
    this.ca.pump();
    return true;
  }
  // the application's command 19
  readout() {
    if (this.kind !== 'LIVE TIME' || this.from === null) return;
    this.count += 1;
    this.ca.takepic_event(TAKE_EVENT.readout);
    this.ca.log.push(['takerdy', `LIVE TIME: a readout while it is open, ${this.count} (S-TAKEPIC)`]);
  }
  // a command that ends the exposure
  stop() { if (this.kind === 'LIVE COMP' && !this.prepares) this.refuse("the series' end", this.count); }
  prepared() { this.ca.takepic_event(TAKE_EVENT.dark_over); }
  refuse(what, frames) {
    throw new FirmwareError(`S-TAKEPIC: LIVE COMP: ${what} is not modelled: asked after frame ${frames} of ${Math.round(this.frame_ms)} ms`);
  }
}
