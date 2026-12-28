// The phase AF's own task (--af native; docs/hle-gaps/4.4.md 4.4.25; E143, E146 and E147 with TAKE and CPU 1 native).
// FCS_IP (0x50952a34) and the two tasks beside it run on CPU 0, its ranging on CPU 1 (FCS_IP_2, FCS_IP_2NDCPU_SUB), and
// the commands of COMMANDS reach it instead of S-FCSREQ: C-AF's first AF and its following, a series and the through
// image's ranging. (The one beside a record, 0x1400, was never posted in the lab and stays S-FCSREQ's.) The windows,
// clusters, history, prediction, drives, results, ends and replies are the firmware's. The lab gives what comes from
// the sensor and from two units:
//   H-FCSTASKS     FCS_IP, FCS_IP_SUB and FCS_IP_NOTIFICATION started from the lab task at the bring-up (X: 0, waiting)
//   H-AFFRAME      the camera driver's request 7 (0x62aec1ac, handed over by 0x50910bff) is kept from cam.c, whose
//                  sensor the lab has not; its frame callback (request +112, 0x50910da4) gets message 1 at a frame's
//                  start and 2 at its end, with the packet at the frame's tag + 160 and the exposure record its +8
//                  names. The pattern and the exposure are what the AF asks for (0x5090d187, 0x5090ce9b), as a camera
//                  that follows its callback (0x62aec1a8) would give. When message 1 has written 0 to the tag
//                  (0x509111df, a stop), the request ends with its completion (request +72, 0x50913af8). A frame's
//                  start reads the camera-state objects 5300, 5322 and 5282 (0x50915e65..0x50915e8c), which nothing in
//                  the lab creates: three errors 0x1c005002 a frame; who uses the values is ?
//   H-AFLENS       the lens's data once a frame, just before its end: the frame counts only when they are less than
//                  3500 us apart (0x509127a7, 0x50912814). On a camera the lens driver's vertical sync asks for them;
//                  here its own request 0x502c3d76 is called as at 0x502c9092, or while the driver polls (0x6296d630 is
//                  1) its poll at once (0x502a9d14)
//   H-AFSYNC       the lens driver in step with the frames: a mode (0x502c6136 gives 2) that the camera driver starts
//                  (0x50151a8f) and feeds with its frames (0x502c6297), and that the lab does not run. While the AF's
//                  request runs the question is answered 2 to all; without it the following gets no drive (0x5094f8c0).
//                  When the driver keeps a command, it is given a frame's start as at 0x502c8b32 (0x502aad5e) and,
//                  after the lens's data, the send as at 0x502c90eb (0x502ab06b). The command (60 80), its place in the
//                  frame and its end are the driver's
//   A-AFFRAME-1    (A) the frames are of capture mode 12, 60 a second, with their end 0.6 of a frame after their start.
//                  Mode 12 is one of the six the AF takes (0x50913638..0x5091385a); which one the camera uses is ?.
//                  Before the AF asks for a pattern, it is 10. The gain, the exposure's times and the packet's fields
//                  that were not read are 0
//   S-PFC          the phase correlator (src/dev/pfc.mjs): ends its runs, computes nothing
//   S-AFMAP        DSP job 0, which turns the correlation into maps on the camera: its maps are made from the scene
//                  here (maps() below)
//   A-AFMAP-1      (A) in S-AFMAP: a window's place is its place in the grid over the whole picture, a whole pass's in
//                  the area of the last grid; its layer the nearest opaque one at its middle; every pattern but a grey
//                  card's has texture; the three qualities are constants; without a live-view scene the picture is in
//                  focus
// Refused by name: a pattern or a frame form that was not read, the following after a session's first AF that ended far
// from focus (frame_start), the noise class (0x5092f86e), which reads the correlation itself, a descriptor of another
// form. FCS_MOVIE, the contrast AF (S-AF), stays S-FCSREQ's. Evidence D unless tagged; addresses E143's.
import { A } from '../fw/model.mjs';
import * as K from './kernel.mjs';
import { runtime, disasm, ISR_SP, ISR_CALLER } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { setterProgram } from './dspeng.mjs';
import { layerAt, touchScene } from './scene.mjs';
import { startsFor } from './cpu1.mjs';

const OLY_TA_ST = A(0x5002C546), LIMIT = 50000000;
const TASKS = ['FCS_IP', 'FCS_IP_SUB', 'FCS_IP_NOTIFICATION'], QUEUE = 0xA3;
const FIRST_AF = 0x1200;
export const COMMANDS = new Map([
  [0x1200, "C-AF's first AF"], [0x1202, "C-AF's following"], [0x1600, "a series'"], [0x1700, "the through image's ranging"],
]);
const REQUEST = A(0x62AEC1AC), KIND = A(0x62AEE1AC), FRAME_REQUEST = 7;
const ASKED = { pattern: A(0x62AEC18C), first: A(0xA33B7D80), second: A(0xA33B7D82), byte: A(0xA33B7D91) };
const LENS = { polls: A(0x6296D630), poll: A(0x502A9D14), ask: A(0x502C3D76), done: A(0x502C90AA) };
// H-AFSYNC: the question, the driver's count of kept commands, its frame's start and its send
const SYNC = { ask: A(0x502C6136), kept: A(0x6296C510), start: A(0x502AAD5E), send: A(0x502AB06B), mode: 255 };
const REPORT = A(0x50988B36), TOLD = 3, NOT_IN_FOCUS = [9984, 9990];   // the report's entry; the record's byte +2: the AF's result
const MODE = 12, FRAMES_A_SECOND = 60, FRAME_NS = Math.round(1e9 / FRAMES_A_SECOND), LENS_AT = 0.55, END_AT = 0.6, LENS_OLD_NS = 3e6;
const TWO_PARTS = [8, 9], ONE_PART = [10, 11, 12];           // the patterns of mode 12 (0x50911e7e)
const FOLLOWING = 3, REFUSED_PATTERN = 8;                    // the AF's kind and the pattern it refuses there (0x509137a7)
const PACKET_AT = 160, PACKET = 108, EXPOSURE = 192;
const LOG_KEPT = 400, KEPT = 64;

// S-AFMAP. Job 0's descriptor in the engine's window (the setter 0x50427e42 copies 304 bytes there from 0x62ec2330)
export const DESCRIPTOR_AT = 0x27C;
const POSITION = [A(0xA33C53B4), A(0xA33C53B0)], NONE = -32768;   // the lens at the exposure, H and V (0x50951de0)
const FRAME_IN_USE = A(0xA33CFBD8), FRAMES = A(0xA33CFBDC), FRAME_SIZE = 332, FRAME_TIME = 284;
const GOOD = 0, NO_TEXTURE = 2, QUALITY = [4096, 64, 4096], D_MAX = 32000, WORD_MAX = 32767, CLASS_NOISE = 8;
export function descriptor(window) {
  const v = new DataView(window.buffer, window.byteOffset + DESCRIPTOR_AT), u = (at) => v.getUint32(at, true);
  const n = { v: u(0), stage: u(8), sub: u(12), whole: u(16), columns: u(20), rows: u(24), area: [28, 32, 36, 40].map(u), f256: u(184), dadb: u(192), out: Array.from({ length: 13 }, (_, k) => u(204 + 4 * k)), class_at: u(256) };
  if (u(176) !== 74 || u(180) !== 16 || n.v > 1 || n.stage > 5 || n.sub > 4 || n.whole > 1 || !n.columns || n.columns > 77 || !n.rows || n.rows > 53 || !n.f256 || !n.dadb) throw new FirmwareError(`S-AFMAP: job 0's descriptor ${JSON.stringify(n)} with ${u(176)} and ${u(180)} at +176: not the form read`);
  return n;
}
// the three numbers of a defocus of `pulses` lens pulses: d (+240), the word (+244) and the pulses (+248) as the AF
// library converts them (0x50934215, 0x5094cb71). d and the word are both 16 bits (0x50934215 stores the word with
// movhu), and below F256 1562 the word is the larger: a defocus past either is cut so that both keep their sign
export function defocus(pulses, f256, dadb) {
  const most = Math.min(D_MAX, Math.floor(WORD_MAX * f256 / 1600) - 2);
  const d = Math.max(-most, Math.min(most, Math.round(pulses * f256 / (50 * dadb)))), word = (Math.trunc(d * 25600 / f256) + 8) >> 4;
  return { d, word, pulses: (word * dadb + 16) >> 5 };
}

export class AfNative {
  constructor(session) {
    this.s = session;
    this.tids = {};                    // H-FCSTASKS: name -> id
    this.request = null;               // H-AFFRAME: the AF's request 7 {tag, done, frame}
    this.due = Infinity; this.woke = null; this.step = 0; this.at = 0; this.part = null; this.asked_ns = 0;
    this.frames = 0; this.refused = 0; this.stops = 0;
    this.taken = [];                   // the commands FCS_IP was given: {command, t_ns}
    this.reports = [];                 // the newest results it reported: {status, told, t_ns}
    this.jobs = 0; this.program = null; this.field = [null, null]; this.last = null; this.class_at = null;
    this.log = [];                     // the newest events: [kind, text]
    this.follow = true;                // false: H-AFSYNC off (a test's control)
    this.exchange = true;              // false: H-AFLENS off (a test's control)
    this.sign = 1;                     // -1: S-AFMAP's defocus turned round (a test's control)
  }
  get lab() { return this.s.lab; }
  note(kind, text) { this.log.push([kind, text]); if (this.log.length > LOG_KEPT) this.log.shift(); }
  bring_up() {
    const { lab } = this, { sim } = lab, starts = startsFor(lab.image), { pfc, lens, clock } = sim.m.devices;
    if (!pfc || !lens) throw new FirmwareError('H-FCSTASKS: no phase correlator or lens controller on this board');
    for (const name of TASKS) {
      const at = starts.filter((x) => x.name === name);
      if (at.length !== 1) throw new FirmwareError(`H-FCSTASKS: ${at.length} starts of ${name} in the block`);
      const b = sim.read(at[0].word, 2), id = b[0] | b[1] << 8, entry = lab.nk.entry(id);
      lab.lt.allow.add(entry);
      const r = lab.call(OLY_TA_ST, { d0: id }, null, null, 200000);
      this.s.settle(`H-FCSTASKS ${name}`);
      if ((r.d0 | 0) !== 0 || (lab.nk.state(id) & 0xF) !== 4) throw new FirmwareError(`H-FCSTASKS: ${name} (0x${id.toString(16)}): OlyTaSt ${r.d0 | 0}, state ${lab.nk.state(id)}`);
      this.tids[name] = id;
      this.note('start', `H-FCSTASKS: ${name} 0x${id.toString(16)}, entry ${h8(entry)}`);
    }
    pfc.connect(lens);
    this.exposure = lab.alloc(new Uint8Array(EXPOSURE), 16);
    this.byte = lab.alloc(new Uint8Array(4), 4);
    this.beat = lab.alloc(new Uint8Array(16), 4);
    lab.hook(SYNC.ask, (h, r) => {
      if (this.follow && this.request) return h.finish(r, { d0: 2 });
      lab.passthrough(r);
    }, 'H-AFSYNC');
    // (the lab's clock stops at a frame's instants; the frame itself is given at the next idle point)
    clock.add({ next: () => (this.woke === this.due ? Infinity : Math.max(this.due, clock.t)), fire: () => { this.woke = this.due; } });
    lab.lt.idle_steps.push(() => this.idle_step());
    lab.hook(REPORT, (h, r) => { this.reported(r); lab.passthrough(r); }, 'fcs-report');
  }
  // the task of TASKS that runs on CPU 0, or null
  current() { const c = this.lab.lt.current(); return TASKS.find((n) => c === this.lab.nk.tcb(this.tids[n])) ?? null; }
  // a post to FCS_IP_EXEC (take.mjs send), w its words: whether FCS_IP takes it
  takes(q, w, r) {
    if (q !== QUEUE || !COMMANDS.has(w[2])) return false;
    this.dsp_ready(r);
    this.taken.push({ command: w[2], t_ns: this.lab.lab_time() });
    if (this.taken.length > KEPT) this.taken.shift();
    if (w[2] === FIRST_AF) this.focus_state('idle');            // an earlier result does not stand for this AF
    this.note('command', `FCS_IP 0x${w[2].toString(16)}, ${COMMANDS.get(w[2])}`);
    return true;
  }
  // S-SCENE's focus state, which the page and a picture's record show
  focus_state(af) { const sc = this.s.scene; if (sc && sc.liveview && sc.af !== af) { sc.af = af; touchScene(sc); } }
  // FCS_IP's report (0x50988b36, a0 {u16 status, u8 when, ...}): S-SCENE's focus state and the camera application's AF
  // OSD take the AF's result from it, as from S-FCSREQ's. Not every status is a result: 9991 is an AF that was stopped,
  // 9992 a first AF's target still to be confirmed (0x509177db..0x50917803): they leave the scene's state
  reported(r) {
    if (this.current() === null) return;
    const b = this.lab.sim.read(r.a0 >>> 0, 4), rec = { status: b[0] | b[1] << 8, told: b[2], t_ns: this.lab.lab_time() }, ok = rec.status === 0;
    this.reports.push(rec);
    if (this.reports.length > KEPT) this.reports.shift();
    this.note('report', `status ${rec.status}, ${rec.told}`);
    if (ok) this.focus_state('ok'); else if (NOT_IN_FOCUS.includes(rec.status)) this.focus_state('ng');
    if (rec.told === TOLD) this.s.camapp.af_native(ok);
  }

  // ---- H-AFFRAME, H-AFLENS
  // the camera driver's request switch, a0 a request of a task that is not TAKE's (take.mjs cam_request): whether it is
  // the AF's
  cam_request(h, r) {
    const q = r.a0 >>> 0, { sim } = this.lab;
    if (q !== REQUEST) return false;
    const id = sim.u32(q) & 0xFFFF;
    if (id !== FRAME_REQUEST || this.request) throw new FirmwareError(`H-AFFRAME: the AF library's request ${id} at ${h8(q)} from ${h8(disasm(r.mdr))}${this.request ? ' while the one before runs' : ': only 7 was read'}`);
    this.request = { tag: sim.u32(q + 60) >>> 0, done: disasm(sim.u32(q + 72) >>> 0), frame: disasm(sim.u32(q + 112) >>> 0) };
    this.note('request', `request 7: tag ${h8(this.request.tag)}, end ${h8(this.request.done)}, frame ${h8(this.request.frame)}`);
    this.plan(0, Math.ceil(this.lab.lab_time()) + FRAME_NS);
    this.part = null;
    h.finish(r, { d0: 0 });
    return true;
  }
  plan(step, at) { this.step = step; this.due = at; if (step === 0) this.at = at; }
  // the request's callbacks, as the camera driver's interrupt calls them
  interrupt(fn, regs) { return K.in_interrupt(this.lab.lt, () => this.lab.calls(fn, regs, ISR_SP, ISR_CALLER, LIMIT)); }
  // whether the AF's kind and pattern take a frame in two parts (0x50911e7e: only its kinds 1..4 look at the pattern)
  two_parts(pattern) {
    const kind = this.lab.sim.u32(KIND) >>> 0;
    if (kind < 1 || kind > 4) return false;
    if (![...TWO_PARTS, ...ONE_PART].includes(pattern)) throw new FirmwareError(`H-AFFRAME: the AF asks for the pattern ${pattern} (kind ${kind}): not read`);
    return TWO_PARTS.includes(pattern);
  }
  idle_step() {
    if (!this.request || this.lab.lab_time() < this.due) return false;
    const now = Math.ceil(this.lab.lab_time());
    if (this.step === 0) {
      // a frame the lab comes to too late is gone, as at a sensor: the next one's start
      if (now > this.at + FRAME_NS / 10) { this.plan(0, this.at + Math.ceil((now - this.at) / FRAME_NS) * FRAME_NS); return 'ready'; }
      this.frame_start(now);
    } else if (this.step === 1) {
      if (this.exchange) this.ask_lens();
      this.asked_ns = now;
      this.plan(2, Math.max(now + 500000, this.at + Math.round(END_AT * FRAME_NS)));
    } else if (this.exchange && now - this.asked_ns > LENS_OLD_NS) this.plan(1, now);
    else {
      const { frame } = this.request;
      this.plan(0, this.at + FRAME_NS);
      this.interrupt(frame, { d0: 0, d1: 2, a0: REQUEST });
    }
    return 'ready';
  }
  // the frame's pattern: what the AF asks for; before it has asked for one of mode 12's (A-AFFRAME-1) the first in one
  // part
  pattern() {
    const asked = this.lab.sim.u32(ASKED.pattern) >>> 0;
    return [...TWO_PARTS, ...ONE_PART].includes(asked) ? asked : ONE_PART[0];
  }
  frame_start(now) {
    const { sim } = this.lab, { tag, frame, done } = this.request, pattern = this.pattern(), half = (at) => { const b = sim.read(at, 2); return b[0] | b[1] << 8; };
    if (this.class_at !== null && (sim.u32(this.class_at) & 15) === CLASS_NOISE) throw new FirmwareError('S-PFC: the AF asked for the noise class of a frame (0x5092f86e), which it makes from the correlation: not modelled');
    // the following with the pattern 8: the AF library frees every such frame with an error (0x509137a3..0x509137e9), so no
    // drive comes until a new S1. The index (0xa33b7d8c) is 0 from the start, and the AF chooses another when a defocus
    // word is 640 or less (0x50946929), so a session's first AF that ends far from focus leaves it 0. In the capture
    // modes 13..15 the frame wait sets 1 (0x5091316a..0x5091317b); the lab's are 12 (A-AFFRAME-1)
    if (sim.u32(KIND) >>> 0 === FOLLOWING && sim.u32(ASKED.pattern) >>> 0 === REFUSED_PATTERN) throw new FirmwareError("H-AFFRAME: C-AF's following after a first AF that ended far from focus, with the pattern index (0xa33b7d8c) still 0: the AF library refuses pattern 8 there (0x509137a7). In the capture modes 13 to 15 it would set 1 (0x5091317b); the lab's frames are of mode 12 (A-AFFRAME-1)");
    this.part = this.two_parts(pattern) && this.part === 1 ? 0 : 1;
    const p = new DataView(new ArrayBuffer(PACKET)), e = new DataView(new ArrayBuffer(EXPOSURE));
    p.setUint32(0, MODE, true); p.setUint32(8, this.exposure, true);
    p.setUint16(16, FRAMES_A_SECOND, true); p.setUint16(18, FRAMES_A_SECOND, true); p.setUint16(32, this.part, true);
    e.setUint32(144, pattern, true); e.setUint16(148, half(ASKED.first), true); e.setUint16(150, half(ASKED.second), true); e.setUint32(172, this.byte, true);
    sim.write(this.byte, sim.read(ASKED.byte, 1));
    sim.write(this.exposure, new Uint8Array(e.buffer));
    sim.write(tag + PACKET_AT, new Uint8Array(p.buffer));
    sim.write(tag + 4, new Uint8Array(4));
    this.frames += 1;
    this.beat_lens();
    this.interrupt(frame, { d0: 0, d1: 1, a0: REQUEST });
    if (half(tag) === 0) {
      this.request = null; this.due = Infinity; this.stops += 1;
      this.note('request', 'the AF stopped it: its end');
      this.interrupt(done, { d0: 0, a0: REQUEST });
      return;
    }
    // (tag +4: the frame's start refused it, with no slot taken: no end follows)
    if (sim.u32(tag + 4) !== 0) { this.refused += 1; this.plan(0, this.at + FRAME_NS); } else this.plan(1, Math.max(now, this.at + Math.round(LENS_AT * FRAME_NS)));
  }
  driver(fn, regs) { K.in_interrupt(this.lab.lt, () => this.lab.call(fn, regs, null, null, LIMIT, null, [ISR_CALLER, ISR_SP])); }
  keeps() { return this.follow && this.lab.sim.read(SYNC.kept, 1)[0] > 0; }     // a drive waits for its frame
  // a frame's start for the driver: the period twice, one part, no exposure mode (what 0x502cb9d0 leaves), the time in
  // us
  beat_lens() {
    if (!this.keeps()) return;
    const b = new DataView(new ArrayBuffer(16)), us = Math.round(FRAME_NS / 1000);
    b.setUint32(0, us, true); b.setUint32(4, us, true); b.setUint8(8, 1); b.setUint8(9, SYNC.mode); b.setUint32(12, Math.floor(this.lab.lab_time() / 1000) >>> 0, true);
    this.lab.sim.write(this.beat, new Uint8Array(b.buffer));
    this.driver(SYNC.start, { a0: this.beat });
  }
  ask_lens() {
    const polls = (this.lab.sim.u32(LENS.polls) & 0xFFFF) === 1;
    if (!polls) return this.driver(LENS.ask, { d0: 1, d1: 0, a0: runtime(LENS.done), a1: 1 });    // its end 0x502c90aa sends
    this.driver(LENS.poll, { d0: 1 });
    if (this.keeps()) this.driver(SYNC.send, {});
  }

  // ---- S-AFMAP
  dsp_ready(r) {
    const { dsp } = this.s.cpu1;
    if (!dsp.ready) dsp.init(r);
    if (this.program !== null) return;
    this.program = setterProgram(dsp.setter(0));
    dsp.unit.allow(this.program, 'job 0, the phase AF\'s evaluation (S-AFMAP)', (c, window) => this.maps(window));
  }
  // the exposure's lab time, s: the frame's record has the time its lens data came, us
  exposed_s() {
    const { sim } = this.lab, slot = sim.u32(FRAME_IN_USE) & 0xFFFF, now = this.lab.lab_time(), us = Math.floor(now / 1000) >>> 0;
    const age = (us - (sim.u32(FRAMES + slot * FRAME_SIZE + FRAME_TIME) >>> 0)) >>> 0;
    if (slot > 3 || age > 1e6) throw new FirmwareError(`S-AFMAP: the frame in use is slot ${slot}, ${age} us old`);
    return now / 1e9 - age / 1e6;
  }
  // job 0's maps, through the descriptor's own pointers: for each window the defocus that takes the lens from where it
  // was at the exposure to where it is focused at the scene's distance there (lensmcu.mjs positionOf), or the code of a
  // window without texture. The maps no reader of which is known (+216, +220, +228, +252) are not written, nor a second
  // reading (the mask at +260 stays 0). The rows of a map follow each other without a gap: 0x50968977 spreads the 5 or
  // 11 columns of a long H window over 39 from the last of them (0x509689c6..0x509689f5)
  maps(window) {
    const n = descriptor(window), { sim } = this.lab, { bus } = sim.m.devices, { mcu } = this.s.lens, sc = this.s.scene, t = this.exposed_s();
    const from = sim.u32(POSITION[n.v]) | 0;
    if (from === NONE) throw new FirmwareError('S-AFMAP: the AF has no lens position for this frame');
    const size = n.columns * n.rows, code = new Uint8Array(size), flags = new Uint32Array(size), q1 = new Uint32Array(size).fill(QUALITY[0]), q2 = new Int16Array(size).fill(QUALITY[1]), q3 = new Uint32Array(size).fill(QUALITY[2]);
    const d = new Int16Array(size), word = new Int16Array(size), pulses = new Int32Array(size), any = new Uint8Array(3);
    if (!n.whole) this.field[n.v] = [n.area[0] / n.columns, (n.area[1] + 1) / n.columns, n.area[2] / n.rows, (n.area[3] + 1) / n.rows];
    const [x0, x1, y0, y1] = n.whole ? this.field[n.v] ?? [0, 1, 0, 1] : [0, 1, 0, 1];
    let middle = null;
    for (let r = 0; r < n.rows; r++) for (let c = 0; c < n.columns; c++) {
      const i = r * n.columns + c, l = sc?.liveview ? layerAt(sc, [x0 + (x1 - x0) * (c + 0.5) / n.columns, y0 + (y1 - y0) * (r + 0.5) / n.rows], t) : null;
      if (sc?.liveview && (!l || l.pattern === 'grey')) { code[i] = NO_TEXTURE; any[2] = 1; word[i] = NONE; continue; }
      const x = defocus(l ? this.sign * (mcu.positionOf(l.depth_m) - from) : 0, n.f256, n.dadb);
      code[i] = GOOD; any[0] = 1; d[i] = x.d; word[i] = x.word; pulses[i] = x.pulses;
      if (c === n.columns >> 1 && r === n.rows >> 1) middle = { from, depth_m: l?.depth_m ?? null, ...x };
    }
    for (const [k, a] of [[0, code], [1, flags], [2, any], [5, q1], [7, q2], [8, q3], [9, d], [10, word], [11, pulses]]) bus.write(n.out[k], new Uint8Array(a.buffer));
    this.jobs += 1;
    this.class_at = n.class_at;
    this.last = { ...n, t_s: t, middle };
    return null;
  }
}
