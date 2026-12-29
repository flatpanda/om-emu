// Focus Stacking's one picture by the image library's own path (docs/hle-gaps/4.3.md 4.3.123; E143, E146 and E147; D
// unless tagged, E143's addresses). REC_IMAGE's run of the library is the firmware's: the create kind 5 (0x50547c5c)
// with its four stages (0x5049e976), the order of the frames, each frame's alignment and verdict (MDET's task,
// 0x507fc402), the mask, the pyramid, the merge and its errors (40662 where too many frames were left out, 0x504a1b03).
// The lab answers what the firmware asks of units that have no model:
//   S-FOCUSDEV  the library's requests, at its dispatch by kind (0x5046d814), each answered as the unit would end it:
//               the pixels where the request wants them, then its callback's phase 12 with the status 0 (0x50494ac5;
//               before it the phase 8 with the length where the codec writes, 0x50494a7e). A development (kinds 0 and
//               21) is the scene of the frame's capture drawn again over the area the request names (the frame the
//               source address belongs to), not the Bayer frame developed; a scale (kind 3) is the lab's own, the mean
//               over an area where it shrinks and the line between two samples where it grows. The final JPEG's stream
//               is S-JPEGENC's
//   A-FOCUSDEV-1  a development of the stage word 45063 (the reference) has its chroma in two planes behind the luma,
//               2304 bytes a row, as job 4 reads it (0x504271f9); the others' (format 3079) are pairs of Cb and Cr
//   A-FOCUSBEST-1  the scale of the stage word 45060 gives |sample - 128|, what job 5 compares a detail with
//               (the pipeline's combiner, 0x50509563, has an offset there that is not decoded)
//   H-FOCUSDRAW the captures are drawn at a quarter of the frame's size a side and enlarged, with --jpeg full at half
//               of it
//   S-FOCUSVEC  the two block searches a frame of the EMS1 engine (src/dev/ems1match.mjs; A-EMS1-2 to A-EMS1-4)
//   S-FOCUSDSP  the DSP's jobs 3 to 7 by the functions of src/dev/focusdsp.mjs in the place of their programs, on the
//               memory the setters name
//   H-FOCUSMDET MDET_CALC_FLAME_TASK started before the first run, as the boot stage would (0x501e9735), and the
//               engine's driver by its init (take.mjs H-EMS1INIT) where nothing has run it
import { FirmwareError } from './errors.mjs';
import { imageLibrary, libraryRequest, stackJobs, handMerge } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { startsFor } from './cpu1.mjs';
import { packRegs } from './sim.mjs';
import { disasm, runtime } from './hle.mjs';
import { TASK_STACKS, TASK_CALLERS } from './display.mjs';
import { renderFrame } from './scene.mjs';
import { searchOf, matchBlocks } from '../dev/ems1match.mjs';
import * as F from '../dev/focusdsp.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const STILL_FRAME = [5184, 3888], SHOWN = 1600;          // (the merged picture's width where the camera shows it)
const LIMIT = 2000000, MDET_TASK = 'MDET_CALC_FLAME_TASK', PAGE = 0x400;
const FORMAT = { packed: 3074, luma: 3076, planes: 3079, stream: 7170 };
const KIND = { develop: 0, scale: 3, fill: 14, chained: 21 }, SOURCE = 20, DESTS = 5;
const STAGE = { reference: 45063, best: 45060 };
const PHASE = { length: 8, end: 12 };

// The samples of a plane from sw x sh to w x h, bytes: the mean over the area each new sample covers where there are
// fewer, else the line between the two it lies between. get(y, line): the source's row y into line
export function rescale(get, sw, sh, w, h, put) {
  const taps = (from, to) => {
    const k = from / to, first = new Int32Array(to), n = k <= 1 ? 2 : Math.ceil(k) + 1, part = new Float32Array(to * n);
    for (let i = 0; i < to; i++) {
      if (k <= 1) {
        const p = Math.min(from - 1, Math.max(0, (i + 0.5) * k - 0.5)), a = Math.min(Math.floor(p), Math.max(0, from - 2));
        first[i] = a; part[i * n] = 1 - (p - a); part[i * n + 1] = p - a;
      } else {
        const a = i * k, b = Math.min(from, a + k);
        first[i] = Math.floor(a);
        for (let j = first[i], q = i * n; j < b - 1e-9; j++, q++) part[q] = (Math.min(j + 1, b) - Math.max(j, a)) / k;
      }
    }
    return { first, n, part };
  };
  const X = taps(sw, w), Y = taps(sh, h), src = new Uint8Array(sw + X.n), rows = new Map(), out = new Uint8Array(w), sum = new Float32Array(w);
  const wide = (y) => {
    let r = rows.get(y);
    if (r) return r;
    get(Math.min(y, sh - 1), src);
    src.fill(src[sw - 1], sw);
    const { first, n, part } = X;
    r = new Float32Array(w);
    for (let i = 0, q = 0; i < w; i++) { let s = 0; for (let k = 0, j = first[i]; k < n; k++, j++, q++) s += src[j] * part[q]; r[i] = s; }
    rows.set(y, r);
    return r;
  };
  for (let y = 0; y < h; y++) {
    const from = Y.first[y];
    for (const k of rows.keys()) if (k < from) rows.delete(k);
    sum.fill(0.5);
    for (let k = 0; k < Y.n; k++) { const f = Y.part[y * Y.n + k]; if (f) { const r = wide(from + k); for (let x = 0; x < w; x++) sum[x] += r[x] * f; } }
    for (let x = 0; x < w; x++) out[x] = sum[x];
    put(y, out);
  }
}

export class FocusRun {
  // rec: REC (rec.mjs); shots: the stack's shot ids in the request's order, addresses: their Bayer frames'; views:
  // their captures', or null without a live view (black frames); wide: the live view's frame in a still's pixels,
  // across; full: --jpeg full. size([w, h]): the size the merged picture is kept at for the file, encode(frame, [w, h])
  // its stream (S-JPEGENC) for the size the codec was asked for, like(stream, frame) another picture's with the same
  // tables
  constructor(rec, { shots, addresses, views, wide, full = false, size, encode, like }) {
    Object.assign(this, { rec, lab: rec.lab, bus: rec.lab.sim.m.devices.bus, shots, addresses, views, wide, step: full ? 2 : 4, size, encode, like });
    this.merged = this.stream = null;  // the merged picture [w, h, rows], and its stream
    this.streams = new Map();          // by destination, the streams the codec was asked for
    this.hooked = []; this.jobs = []; this.searches = []; this.requests = []; this.drawn = null;
    this.mutant = rec.s.opts.mutant;
  }
  no(why) { return new FirmwareError(`S-FOCUSDEV: the focus stack of the shots ${this.shots.join(', ')}: ${why} (docs/hle-gaps/4.3.md 4.3.123)`); }
  u32(a) { return this.lab.sim.u32(a >>> 0) >>> 0; }
  // a picture record: address, format, pitch, size, and the area taken of it (the words between the address and the
  // format are a second plane's or an address's high half: always 0 in a stack's requests, X)
  picture(a) {
    const o = this.layout.form, [at, form, size, area] = [0, o, o + 4, o + 8].map((k) => this.u32(a + k)), low = (v) => v & 0xffff, high = (v) => v >>> 16;
    for (let k = 4; k < o; k += 4) if (at && this.u32(a + k)) throw this.no(`a picture with the second address ${h8(this.u32(a + k))}`);
    return { at, format: low(form), pitch: high(form), w: low(size), h: high(size), area: [low(area), high(area)], middle: this.u32(a + o + 16) };
  }
  read(at, n) { if (!this.bus.span(at, n)) throw this.no(`${n} bytes at ${h8(at)} lie outside the lab's memory`); const b = new Uint8Array(n); this.bus.read(at >>> 0, b); return b; }
  write(at, b) { if (!this.bus.span(at, b.length)) throw this.no(`${b.length} bytes at ${h8(at)} lie outside the lab's memory`); this.bus.write(at >>> 0, b); }

  // everything the run needs before it starts; undone by stop(), but for the hooks at the addresses it returns
  start() {
    const { lab, rec } = this, img = lab.image, { ems1 } = lab.sim.m.devices, dsp = rec.s.cpu1?.dsp;
    const L = ruleOf(img, 'imageLibrary', () => imageLibrary(img)), J = ruleOf(img, 'stackJobs', () => stackJobs(img)), H = ruleOf(img, 'handMerge', () => handMerge(img));
    this.layout = ruleOf(img, 'libraryRequest', () => libraryRequest(img));
    if (!L || !J || !H || !ems1 || !dsp) throw this.no('the library\'s dispatch, the DSP\'s jobs 3 to 7 or EMS1 are not found on this body');
    this.mdet(H.ems1);
    const kept = { waits: ems1.waits, blocks: ems1.blocks };
    ems1.waits = () => true;
    ems1.blocks = (channels, params) => this.search(channels, params);
    for (const [n, job] of Object.entries(J)) this.hooked.push(...dsp.job(+n, job, 'S-FOCUSDSP, Focus Stacking', { output: (c, window) => this.job(+n, window) }));
    // (the dispatch may have a session's observer already, take.mjs iseq_watch's or the probe's, imgwatch.mjs: stop() puts
    // it back, so the address is none of `hooked`, which REC deletes afterwards)
    const at = runtime(L.dispatch), had = lab.hooks.get(at);
    this.undo = () => { Object.assign(ems1, kept); if (had) lab.hooks.set(at, had); else lab.hooks.delete(at); };
    lab.hook(L.dispatch, (h, r) => { lab.image_watch?.(lab, r); this.request(h, r, r.a0 >>> 0, lab.sim.read((r.a0 >>> 0) + L.kind_at, 1)[0]); }, 'S-FOCUSDEV');
    for (const n of ['S-FOCUSDEV', 'A-FOCUSDEV-1', 'A-FOCUSBEST-1', 'H-FOCUSDRAW', 'S-FOCUSVEC', 'A-EMS1-2', 'A-EMS1-3', 'A-EMS1-4', 'S-FOCUSDSP', 'H-FOCUSMDET']) rec.ran.add(n);
    return this.hooked;
  }
  stop() { this.undo?.(); this.undo = null; }
  // H-FOCUSMDET, once a session
  mdet(init) {
    const { lab, rec } = this, { camapp } = rec.s, S = startsFor(lab.image).filter((x) => x.name === MDET_TASK), who = 'H-FOCUSMDET';
    if (S.length !== 1) throw this.no(`${who}: ${S.length} starts of ${MDET_TASK}`);
    if (!camapp.ems1_ready) { lab.call(init, null, null, null, LIMIT); camapp.ems1_ready = true; rec.ran.add('H-EMS1INIT'); }
    const b = lab.sim.read(S[0].word, 2), t = b[0] | b[1] << 8;
    if (lab.nk.state(t) !== 0x10) return;
    lab.lt.allow.add(lab.nk.entry(t));
    const [rc] = lab.nk.svc('act_tsk', { d0: t });
    if (rc !== 0) throw this.no(`${who}: act_tsk(${t}) = ${rc}`);
    rec.s.settle(who);
    if ((lab.nk.state(t) & 0xF) !== 4) throw this.no(`${who}: ${MDET_TASK} (task ${t}) is not waiting after its start (state ${lab.nk.state(t)})`);
  }

  // S-FOCUSVEC: the engine's run on its channels
  search(channels, params) {
    for (let k = 0; k < 5; k++) {
      if (!(channels & 1 << k)) continue;
      const J = searchOf((o) => (params[PAGE * k + o] ?? 0) >>> 0);
      if (J.skip) throw this.no(`S-FOCUSVEC: EMS1's channel ${k}: ${J.skip}`);
      const { records, candidates } = matchBlocks(this.read(J.ref, J.pitch * J.h), this.read(J.cur, J.pitch * J.h), J);
      this.write(J.records, records); this.write(J.candidates, candidates);
      this.searches.push({ cols: J.cols, rows: J.rows, w: J.w, h: J.h });
    }
  }

  // S-FOCUSDEV: the request at a of the kind; its end is told from here, the dispatch returns 0
  request(h, r, a, kind) {
    const at = kind === KIND.chained ? a + this.layout.inner : a, stage = this.u32(at + 12) & 0xffff, src = kind === KIND.fill ? null : this.picture(at + SOURCE), own = kind === KIND.chained ? KIND.develop : kind;
    const dst = own in this.layout.dests ? Array.from({ length: DESTS }, (_, k) => this.picture(at + this.layout.dests[own] + this.layout.stride * k)).filter((d) => d.at) : [];
    this.requests.push({ kind, stage, src, dst });
    let length = null;
    if (own === KIND.develop) this.develop(stage, src, dst);
    else if (own === KIND.scale) length = this.scale(stage, src, dst);
    else if (own !== KIND.fill) throw this.no(`a request of the library's kind ${kind} (stage ${stage}): not modelled`);
    if (length !== null) this.tell(r, a, PHASE.length, length);
    this.tell(r, a, PHASE.end, 0);
    h.finish(r, { d0: 0 });
  }
  // the request's callback as the unit's end would call it (0x5048011d: a0 the value, d0 the phase, a1 the request's
  // word)
  tell(r, a, phase, value) {
    const { lab } = this, saved = { ...r };
    lab.calls(disasm(this.u32(a)), { d0: phase, a0: value, a1: this.u32(a + 4) }, TASK_STACKS[lab.depth], TASK_CALLERS[lab.depth], LIMIT);
    if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw this.no('the registers of the request\'s task were not taken back');
  }
  // the capture's scene over `area` pixels of its frame's middle, drawn at w x h: [w, h, rows of Y Cb Y Cr]
  draw(k, area, w, h) {
    const key = [k, area, w, h].join();
    if (this.drawn?.key === key) return this.drawn.frame;
    const v = this.views?.[k];
    let frame;
    if (v) {
      const { at, part } = v.window ?? { at: [0.5, 0.5], part: 1 };
      frame = renderFrame(v.scene, w, h, v.t, v.frame_no, 1, { at, part: part * area[0] / this.wide }, null, v.light ?? null);
    } else { const row = new Uint8Array(2 * w); for (let x = 1; x < 2 * w; x += 2) row[x] = 128; frame = [w, h, Array.from({ length: h }, () => row)]; }
    this.drawn = { key, frame };
    return frame;
  }
  develop(stage, src, dst) {
    let k = this.addresses.indexOf(src.at);
    if (k < 0) throw this.no(`a development of ${h8(src.at)}, which is none of its frames (${this.addresses.map(h8).join(', ')})`);
    if (this.mutant === 'stack-one') k = 0;                                       // the control: each frame the first
    if (!dst.length || src.area.some((v, i) => v <= 0 || v > STILL_FRAME[i])) throw this.no(`a development of ${src.area.join(' x ')} pixels to ${dst.length} pictures`);
    const [w, h, rows] = this.draw(k, src.area, src.area[0] / this.step, src.area[1] / this.step);
    const take = (o, step) => (y, line) => { const r = rows[y]; for (let x = o, i = 0; x < 2 * w; x += step, i++) line[i] = r[x]; };
    for (const d of dst) {
      if (d.format !== FORMAT.luma && d.format !== FORMAT.planes) throw this.no(`a development to the format ${d.format}`);
      rescale(take(0, 2), w, h, d.w, d.h, (y, line) => this.bus.write(d.at + y * d.pitch, line));
      if (d.format === FORMAT.luma) continue;
      const cw = d.w >> 1, ch = d.h >> 1, to = (d.at + d.pitch * d.h) >>> 0;
      const both = [1, 3].map((o) => { const p = new Uint8Array(cw * ch); rescale(take(o, 4), w >> 1, h, cw, ch, (y, line) => p.set(line, y * cw)); return p; });
      if (stage === STAGE.reference) {                                            // A-FOCUSDEV-1
        const pitch = (cw + 127) & -128;
        both.forEach((p, c) => { for (let y = 0; y < ch; y++) this.bus.write(to + (c * ch + y) * pitch, p.subarray(y * cw, (y + 1) * cw)); });
      } else {
        const line = new Uint8Array(2 * cw);
        for (let y = 0, i = 0; y < ch; y++) { for (let x = 0; x < cw; x++, i++) { line[2 * x] = both[0][i]; line[2 * x + 1] = both[1][i]; } this.bus.write(to + y * d.pitch, line); }
      }
    }
  }
  // kind 3; returns the length of the stream where a destination is the codec's
  scale(stage, src, dst) {
    let length = null;
    const [w, h] = src.area.every(Boolean) ? src.area : [src.w, src.h], unit = src.format === FORMAT.packed ? 2 : 1;
    if ((src.format !== FORMAT.packed && src.format !== FORMAT.luma) || !dst.length) throw this.no(`a scale of the format ${src.format} to ${dst.length} pictures (stage ${stage})`);
    // (the area's middle: the word +24, 0 for the picture's own)
    const x0 = src.middle ? (src.middle & 0xffff) - (w >> 1) : (src.w - w) >> 1, y0 = src.middle ? (src.middle >>> 16) - (h >> 1) : (src.h - h) >> 1, raw = new Uint8Array(w * unit);
    if (x0 < 0 || y0 < 0 || x0 + w > src.w || y0 + h > src.h || (unit === 2 && x0 & 1)) throw this.no(`a scale of ${w} x ${h} pixels at (${x0}, ${y0}) of ${src.w} x ${src.h}`);
    // the samples o, o + step, .. of a row
    const row = (o, step) => (y, line) => { this.bus.read((src.at + ((y0 + y) * src.pitch + x0) * unit) >>> 0, raw); for (let i = 0, x = o; x < raw.length; i++, x += step) line[i] = raw[x]; };
    const packed = (pw, ph) => {
      const rows = Array.from({ length: ph }, () => new Uint8Array(2 * pw));
      for (const [o, step] of [[0, 2], [1, 4], [3, 4]]) rescale(row(o, step), w * 2 / step, h, pw * 2 / step, ph, (y, line) => { const r = rows[y]; for (let i = 0, x = o; i < line.length; i++, x += step) r[x] = line[i]; });
      return [pw, ph, rows];
    };
    if (!this.bus.span(src.at, src.pitch * unit * src.h)) throw this.no(`the picture at ${h8(src.at)} lies outside the lab's memory`);
    for (const d of dst) {
      if (d.format !== FORMAT.luma && unit !== 2) throw this.no(`a scale of the format ${src.format} to ${d.format}`);
      if (d.format === FORMAT.stream) {                                           // S-JPEGENC's stream, or a small one of the lab's
        const first = this.streams.keys().next().value ?? d.at;
        this.stream ??= this.encode(this.merged = packed(...this.size([w, h])), [d.w, d.h]);
        const b = d.at === first ? this.stream : this.like(this.stream, packed(d.w, d.h));
        this.streams.set(d.at, b);
        this.write(d.at, b);
        length = b.length;
      } else if (d.format === FORMAT.packed) {
        const [, , rows] = packed(d.w, d.h), at = d.at + 2 * (d.area[1] * d.pitch + d.area[0]);
        if (!this.bus.span(at, 2 * d.pitch * (d.h - 1) + 2 * d.w)) throw this.no(`the picture of ${d.w} x ${d.h} at ${h8(at)} lies outside the lab's memory`);
        rows.forEach((r, y) => this.bus.write((at + 2 * y * d.pitch) >>> 0, r));
      } else if (d.format !== FORMAT.luma) throw this.no(`a scale to the format ${d.format} (stage ${stage})`);
      else if (stage === STAGE.best) {
        if (w !== d.w || h !== d.h) throw this.no(`the scale of the stage ${stage} from ${w} x ${h} to ${d.w} x ${d.h}`);
        const get = row(0, unit), line = new Uint8Array(w);
        for (let y = 0; y < h; y++) { get(y, line); for (let x = 0; x < w; x++) line[x] = Math.abs(line[x] - 128); this.bus.write(d.at + y * d.pitch, line); }
      } else rescale(row(0, unit), w, h, d.w, d.h, (y, line) => this.bus.write(d.at + y * d.pitch, line));
    }
    return length;
  }

  // S-FOCUSDSP: the end of job n's run on one channel. The jobs that go over two channels are done whole at the end of
  // the first part's
  job(n, window) {
    const v = new DataView(window.buffer, window.byteOffset), at = (o) => v.getUint32(o, true), low = (o) => v.getUint16(o, true), B = (a, len) => this.read(a, len);
    if (n === 3) {
      if (at(0x58) !== 0) return null;
      const sp = low(0x18), sw = low(0x1a), sh = low(0x1c), pitch = low(0x1e), cp = low(0x20), w = low(0x22), h = low(0x24);
      const M = F.warpBlocks(this.read(at(8), 8 * F.COLS * F.ROWS), { sw, sh, w, h }), Y = B(at(0), sp * sh), out = new Uint8Array(pitch * h);
      F.warpPlane(Y, { pitch: sp, sw, sh }, M, w, h, out, pitch);
      this.write(at(0xc), out);
      const C = B(at(4), sp * (sh >> 1));
      [0x10, 0x14].forEach((o, c) => { const p = new Uint8Array(cp * (h >> 1)); F.warpPlane(C, { from: c, step: 2, pitch: sp, sw: sw >> 1, sh: sh >> 1 }, M, w >> 1, h >> 1, p, cp, 2); this.write(at(o), p); });
    } else if (n === 4) {
      if (at(0xdc) !== 0) return null;
      const pitch = at(0xc0), hp = at(0xc4), w = at(0xc8), h = at(0xcc), planes = at(0xd4);
      for (let c = 0; c < planes; c++) {
        const detail = new Uint8Array(pitch * h), half = new Uint8Array(hp * (h >> 1));
        F.split(B(at(0xac + 4 * c), pitch * h), pitch, w, h, { detail, half, outPitch: pitch, halfPitch: hp });
        this.write(at(0xb8) + c * detail.length, detail); this.write(at(0xbc) + c * half.length, half);
      }
    } else if (n === 5) {
      const pitch = at(0xd8), hp = at(0xdc), w = low(0xe0), h = low(0xe2), last = at(0xe8) === 5, best = B(at(0xc0), pitch * h), weight = new Uint8Array(pitch * h);
      const half = last ? { weight: new Uint8Array(hp * (h >> 1)), mask: B(at(0xc8), hp * (h >> 1)), pitch: hp } : null;
      F.weigh(B(at(0xbc), pitch * h), pitch, w, h, { best, mask: B(at(0xc4), pitch * h), maskPitch: pitch, weight, half });
      this.write(at(0xd4), best); this.write(at(0xcc), weight);
      if (half) this.write(at(0xd0), half.weight);
    } else if (n === 6) {
      if (at(0x2c) !== 0) return null;
      const pitch = at(0x1c), h = at(0x20), planes = at(0x24) === 1 ? 1 : 3, weight = B(at(0x18), pitch * h);
      for (let c = 0; c < planes; c++) {
        const stack = B(at(0x10) + c * pitch * h, pitch * h);
        F.blend(stack, B(at(0x14) + c * pitch * h, pitch * h), weight, pitch, pitch, h);
        this.write(at(0x10) + c * pitch * h, stack);
      }
    } else {
      const pitch = at(0xb4), sp = at(0xb8), w = at(0xc0), h = at(0xc4), last = at(0xcc) !== 0, level = at(0xc8), sh = h >> 1;
      const small = (c) => B(at(0xac) + c * sp * sh, sp * sh);
      if (last) {
        const out = new Uint8Array(2 * pitch * h);
        F.join(B(at(0xa8), pitch * h), pitch, small(0), sp, w, h, out, 2 * pitch, 2);
        F.joinChroma([small(1), small(2)], sp, w, h, out, 2 * pitch);
        this.write(at(0xb0), out);
      } else for (let c = 0; c < (level === 1 ? 1 : 3); c++) {
        const out = new Uint8Array(pitch * h);
        F.join(B(at(0xa8) + c * pitch * h, pitch * h), pitch, small(c), sp, w, h, out, pitch);
        this.write(at(0xb0) + c * pitch * h, out);
      }
    }
    this.jobs.push(n);
    return null;
  }
}
