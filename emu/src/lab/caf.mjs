// Continuous AF's lock-on natively, with a pretend subject (docs/hle-gaps/4.4.md 4.4.22): the focus library's own
// functions that decide, frame by frame, whether the lens follows a jump of the subject or is held, run on a machine
// that holds the firmware alone (no kernel, no tasks), in the order C-AF's frame runs them. The addresses are the
// body's, read by src/fw/facts.mjs cafLockOn, which has their evidence; a body the rule does not read is refused.
//
// One frame: the lock-on (exec) compares the measured position with the line fitted to the frames before it and
// answers the defocus to drive (0 while it holds the lens); the frame's record, with the lock-on's status, goes into the
// ring of 16; the line is fitted again to the ring. All of that is the firmware's. What the lab does around it:
//   H-CAFSEQ    the calls themselves, made one after another in place of C-AF's task and its calculation task
//   S-CAFLENS   the lens the functions ask for: its focus depth in pulses (the lens record's table on the camera), its
//               class 2 (the class the depth reads as a lens with the depth from its own data) and no correction by the
//               zoom step
//   S-CAFTIME   the time: the frame's plus A-CAFDELAY
//   A-CAFREC    the frame's words the bench gives: a measurement in focus reach (AF result 0) of one AF area the camera
//               stays on, the exposure's time, the position, the depth and the lens's drive; the others 0
//   A-CAFUNIT   the defocus given is the distance from the lens to the measured position in pulses; the lens is there
//               at the next frame (no lens lag, no measurement noise unless the track gives it)
// Not here (4.4.22): which AF area is measured (the order of the targets is read, the choice among the measured areas
// needs sensor data), the scan when nothing is measured, the prediction of a moving subject for the exposure, and the
// lens's own frames.
import { HLE } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { cafLockOn } from '../fw/facts-controls.mjs';
import { IMAGE_BASE, A } from '../fw/model.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export class CafError extends FirmwareError {}

// The menu's C-AF Sensitivity and the lock-on's status byte, by its traces (facts.mjs cafLockOn: "start", "continue",
// "stop"; 4 where the hold ran out; 0 where nothing is held)
export const LEVELS = [-2, -1, 0, 1, 2];
export const STATUS = { 0: 'follow', 1: 'hold', 2: 'hold', 3: 'back', 4: 'give-up' };
const RECORD = 0x78, SHOT = 12, FRAME = 0x1c, CONTEXT = 0x88c, RING = 16;   // the sizes the functions copy
const LIMIT = 2000000;
// the lab's data area, below HLE's: the record, the shot's words, the frame, the count and the fit's output
const AREA = A(0xA2201000), AT = { record: 0, shot: 0x100, frame: 0x200, count: 0x300, fit: 0x400 };
const DELAY_US = 5000;                                                      // A-CAFDELAY: the exposure's middle to the decision
const LENS_CLASS = 2, NO_POSITION = 0x80000000;
const FNUMBER = 2.8;

export class CafBench {
  // env: { rom, createHash }: the body's run-time image (checks/lib/env.mjs loadImage); depth: the focus depth in pulses
  constructor(env, { depth = 42 } = {}) {
    try { this.f = cafLockOn(env.rom); } catch (e) { throw new CafError(`C-AF: ${e.message}`); }   // (E125, E134, E137: another form)
    if (!this.f) throw new CafError('C-AF: this firmware has no lock-on in the form the rule reads (src/fw/facts.mjs cafLockOn)');
    this.lab = new HLE(env);
    this.lab.install_base_stubs();
    this.time_us = 0;
    this.depth(depth);
    const { f, lab } = this, stub = (fn, name, value) => lab.hook(fn, (h, r) => h.finish(r, { d0: value() >>> 0 }), name);
    stub(f.now, 'S-CAFTIME', () => this.time_us);
    stub(f.depth, 'S-CAFLENS depth', () => this.depth_pulses);
    stub(f.kind, 'S-CAFLENS class', () => LENS_CLASS);
    stub(f.corrected, 'S-CAFLENS zoom', () => 0);
    this.level = null;
  }
  close() { this.lab.close(); }
  depth(pulses) {
    if (!(Number.isInteger(pulses) && pulses > 0 && pulses < 0x1000)) throw new RangeError(`the focus depth ${pulses}: want 1..4095 pulses`);
    this.depth_pulses = pulses;
  }
  // C-AF's start: the level's thresholds, an empty ring and no line
  start(level) {
    if (!LEVELS.includes(level)) throw new RangeError(`C-AF Sensitivity ${level}: want -2..2`);
    this.level = level;
    this._call(this.f.init, { d0: level });
    this._call(this.f.clear_ring);
    this._call(this.f.clear_fit);
    return this.settings();
  }
  // what the start read for the level: whether it holds at all, for how long, and the two thresholds
  settings() {
    const { state } = this.f;
    return { need: this._u(state.need, 1) === 1, hold_ms: this._u(state.hold_ms, 2), th_plus: this._u(state.th_plus, 1), th_minus: this._u(state.th_minus, 1) };
  }
  // One frame: {ms, the exposure's time; measured, the position in pulses that brings the measured subject in focus;
  // lens, the lens's position}. Returns {drive, the defocus the firmware asks for; status, name (STATUS), line {valid,
  // slope in pulses a ms, at}, records, window}
  frame({ ms, measured, lens }) {
    if (this.level === null) throw new CafError('C-AF: a frame before start()');
    const { f, lab } = this, us = Math.round(ms * 1000), defocus = measured - lens;
    if (![measured, lens].every((v) => Number.isInteger(v) && Math.abs(v) < 0x40000000)) throw new RangeError(`the positions ${measured}, ${lens}: want whole pulses`);
    if (Math.abs(defocus) > 0x7fff) throw new RangeError(`the defocus ${defocus}: more than the frame's halfword holds`);
    this.time_us = us + DELAY_US;
    const fr = block(FRAME);
    fr.setInt16(0x0a, defocus, true); fr.setInt32(0x04, -1, true); fr.setInt32(0x0c, measured, true); fr.setUint32(0x14, us >>> 0, true); fr.setUint8(0x18, 1);
    const drive = this._call(f.exec, { a0: this._put('frame', fr) }).d0 << 16 >> 16, status = this._u(f.state.status, 1);
    const rec = block(RECORD);
    rec.setUint8(0x04, status); rec.setFloat32(0x0c, FNUMBER, true);
    for (const [o, v] of [[0x28, measured], [0x2c, NO_POSITION | 0], [0x30, NO_POSITION | 0], [0x50, measured], [0x74, lens]]) rec.setInt32(o, v, true);
    rec.setUint16(0x56, this.depth_pulses, true); rec.setUint32(0x60, us >>> 0, true);
    this._call(f.set_record, { a0: this._put('record', rec) });
    this._call(f.push);
    const list = this._call(f.list, { d0: RING, a0: AREA + AT.count }).a0, records = this._u(AREA + AT.count, 4);
    const shot = block(SHOT);
    shot.setInt8(3, this.level); shot.setUint8(4, 1); shot.setUint8(7, 1); shot.setUint16(10, this.depth_pulses, true);
    const out = new Uint8Array(4); new DataView(out.buffer).setUint32(0, AREA + AT.fit, true);
    this._call(f.fit, { d0: records, d1: this._call(f.current).a0, a0: this._put('shot', shot), a1: list }, out);
    this._call(f.commit, { a0: AREA + AT.fit });
    const c = this._call(f.current).a0, ctx = new DataView(Uint8Array.from(this._read(c, CONTEXT)).buffer);
    if (!(status in STATUS)) throw new CafError(`C-AF: the lock-on's status ${status} is not one of ${Object.keys(STATUS)}`);
    return { drive, status, name: STATUS[status], records, window: ctx.getUint32(4, true),
      line: { valid: ctx.getUint8(0x850) === 1, slope: ctx.getFloat32(0x854, true), at: ctx.getFloat32(0x858, true) } };
  }
  _put(name, v) { this.lab.sim.write(AREA + AT[name], new Uint8Array(v.buffer)); return AREA + AT[name]; }
  _read(a, n) {
    const out = new Uint8Array(n);
    for (let o = 0; o < n; o += 0x400) out.set(this.lab.sim.read(a + o, Math.min(0x400, n - o)), o);
    return out;
  }
  _u(a, n) { return this.lab.sim.read(a, n).reduce((v, b, k) => v + b * 2 ** (8 * k), 0); }
  _call(fn, regs = {}, stack = null) {
    try { return this.lab.call(fn, Object.fromEntries(Object.entries(regs).map(([k, v]) => [k, v >>> 0])), stack, null, LIMIT); } catch (e) {
      if (!(e instanceof FirmwareError)) throw e;
      throw new CafError(`C-AF: ${h8(fn)} (run-time ${h8(fn - 0x50000000 + IMAGE_BASE)}): ${e.message}`);
    }
  }
}
const block = (n) => new DataView(new ArrayBuffer(n));

// The subject's side: a track of what stands in front of the AF area, in mm from the camera, and the thin lens that
// turns a distance into a focus position (no firmware in it).
//   still:MS      the subject stays; to:MM:MS  it moves evenly to MM in MS; jump:MM  the AF area now sees MM (another
//   subject, or the same one after a cut); block:MM:MS  something at MM covers it for MS, then the subject is back
// A block does not stop the subject: a `to` after it starts where the subject was. A jump takes no time: something must
// follow it (checkTrack).
export function parseTrack(text) {
  const items = String(text).trim().split(/\s+/).filter(Boolean).map((t) => {
    const [kind, ...v] = t.split(':'), n = v.map(Number), want = { still: 1, to: 2, jump: 1, block: 2 }[kind];
    if (want === undefined || n.length !== want || !n.every((x, k) => v[k] !== '' && Number.isFinite(x) && x > 0)) throw new RangeError(`the track's ${JSON.stringify(t)}: want still:MS, to:MM:MS, jump:MM or block:MM:MS`);
    return kind === 'still' ? { kind, ms: n[0] } : kind === 'jump' ? { kind, mm: n[0], ms: 0 } : { kind, mm: n[0], ms: n[1] };
  });
  if (!items.length) throw new RangeError('the track is empty');
  return items;
}
export function trackAt(items, start, ms) {
  let mm = start, t = 0;
  for (const i of items) {
    const inside = ms < t + i.ms;
    if (i.kind === 'jump') mm = i.mm;
    else if (i.kind === 'block' && inside) return { subject: mm, seen: i.mm };
    else if (i.kind === 'to') { if (inside) mm += (i.mm - mm) * (ms - t) / i.ms; else mm = i.mm; }
    if (inside) return { subject: mm, seen: mm };
    t += i.ms;
  }
  return { subject: mm, seen: mm };
}
export const trackMs = (items) => items.reduce((s, i) => s + i.ms, 0);
// the times of a track's frames, ms
const frameTimes = (items, fps) => {
  if (!(fps > 0 && fps <= 240)) throw new RangeError(`${fps} frames a second: want 1..240`);
  const out = [], end = trackMs(items);
  for (let k = 0; k * 1000 / fps < end; k++) out.push(k * 1000 / fps);
  return out;
};
// Refuses a distance no frame sees: a jump with no frame before the next one or the track's end, or with a block over
// all of them, and a block between two frames. The run would read as if the lock-on had not answered it
export function checkTrack(items, fps) {
  const frames = frameTimes(items, fps), seen = new Set();
  // the items a frame sees: the block it is in, else the last jump before it
  let t = 0, k = 0, jump = null;
  for (const i of items) {
    if (i.kind === 'jump') jump = i;
    for (t += i.ms; k < frames.length && frames[k] < t; k++) seen.add(i.kind === 'block' ? i : jump);
  }
  const lost = items.find((i) => (i.kind === 'jump' || i.kind === 'block') && !seen.has(i));
  if (lost) throw new RangeError(`the track's ${lost.kind}:${lost.mm}${lost.kind === 'block' ? `:${lost.ms}` : ''}: no frame sees it at ${fps} frames a second${lost.kind === 'jump' ? ' (add still:MS after it)' : ''}`);
}

// A-CAFOPT: the image distance's change from infinity, f^2 / (u - f), in pulses of 1 um, larger for a nearer subject
// (nearIsLarger false turns that round: which way a camera's pulses count is not read, ?); the focus depth F x 15 um
const PULSES_PER_MM = 1000, CIRCLE_MM = 0.015;
export function optics({ focal = 40, fnumber = 2.8, nearIsLarger = true } = {}) {
  if (!(focal > 0 && fnumber > 0)) throw new RangeError(`the lens: focal length ${focal} mm, F${fnumber}`);
  return {
    depth: Math.max(1, Math.round(fnumber * CIRCLE_MM * PULSES_PER_MM)),
    position(mm) {
      if (!(mm > 2 * focal)) throw new RangeError(`the subject at ${mm} mm: want more than twice the focal length ${focal} mm`);
      const p = Math.round(focal * focal / (mm - focal) * PULSES_PER_MM);
      return nearIsLarger ? p : -p;
    },
  };
}

// A track run at a level: every frame's {ms, subject, seen, lens (its position before the drive), drive, status, name}
export function runTrack(bench, { level = 0, track, start = 3000, fps = 30, lens = {} }) {
  const items = typeof track === 'string' ? parseTrack(track) : track, o = optics(lens), out = [];
  checkTrack(items, fps);
  bench.depth(o.depth);
  const settings = bench.start(level);
  let at = o.position(start);
  for (const ms of frameTimes(items, fps)) {
    const { subject, seen } = trackAt(items, start, ms), measured = o.position(seen);
    const r = bench.frame({ ms: ms + 1000, measured, lens: at });
    out.push({ ms, subject, seen, lens: at, ...r });
    at += r.drive;
  }
  return { settings, depth: o.depth, frames: out };
}
// The run as spans of one name: [{name, from, to (ms), frames, driven (pulses)}]
export function spans(frames) {
  const out = [];
  for (const f of frames) {
    const last = out.at(-1);
    if (last?.name === f.name) { last.to = f.ms; last.frames += 1; last.driven += f.drive; } else out.push({ name: f.name, from: f.ms, to: f.ms, frames: 1, driven: f.drive });
  }
  return out;
}
