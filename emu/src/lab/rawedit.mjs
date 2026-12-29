// Playback's RAW edit and Image Overlay on the OM-1's generation (docs/hle-gaps/4.8.md 4.8.60; E143, E146, E147;
// addresses E143's). The play module decodes the RAW file into a shot's Bayer buffer (S-CIC, 4.3.91), fills the shot's
// record from the file's maker note (0x518acb58) and from the settings, and asks REC, in REC_EXEC_MAIN's queue with
// command 16 and the Mode in the block, for the picture (D, X):
//   4099  RAW edit, for the screen: play_rec_raw_edit 0x518bb854, sent synchronously. The picture of 5184 x 3888 in the
//         image format 3074 in the buffer whose handle is at +86; the module reduces it for the display (0x518b2591)
//   4100  the file, at Yes; 4106 the ART bracket's files
//   4101  Image Overlay's sum: play_rec_multi_raw 0x518bbb00, posted, REC's reply polled every 100 ms: the frames of 2
//         or 3 files in the target's Bayer buffer, by REC's combine step as a multiple exposure's (4.3.89)
//   4102  its picture for the screen: play_rec_raw_to_yc 0x518bba50, the size at +94..+104
//   4097  its file
// In place of those tasks' answers by S-MODACK:
//   H-RECEDIT    REC_MAIN and REC_PREPRO (on E146 and E147 REC_RAWNR too) started at the session's first such request,
//                as REC_IMAGE and REC_FILE are at the first picture (H-RECIMAGE, H-RECFILE); the request stays in the
//                queue, and REC does with it what the camera's does: the packet, the white balance and levels in
//                0x5054ef23, the image library's request, the JPEG's buffer, header and file, and the reply. The
//                requests of the application itself still go to S-MODACK, S-TAKEPIC and S-RECREQ. Mode 4097, Image
//                Overlay's file, is REC_PREPRO_STLNML's on CPU 2, whose tasks do not run here: REC_PREPRO takes it, the
//                same function 0x5054ef23 on the packet and the same post to REC_IMAGE (0x5054edbc and 0x5054ee26, D).
//                REC keeps each record's white balance in a cache under the low half of the record's key. A shot's is the
//                shot counter (setting 25380), which a camera keeps over power-off, an edit's the play module's own
//                counter, 1 at each start (X). In the lab a blank store starts the shots at 1 too, so that an edit would
//                get the gains of the shot of its number, and that shot the edit's: the edit's keys are kept out of the
//                shots' slots (cache_apart). A camera with a few shots taken may mix them up itself (I)
//   S-RAWDEV     the image library's development of the Bayer frame (its parameter set and run, 0x50542c97 and
//                0x50542407), which the lab's devices do not do for a whole picture: the frame of the shot's buffer
//                developed as rawscene.mjs develops a sum's (rawPicture), by the black levels, the clip level and the
//                gains in the record; for the screen at the size and place of the request's destination record, for a
//                file as the JPEG at the size the lab records at that aspect (H-PICSIZE; S-JPEGENC's encoder and places)
//   A-RAWDEV-1   what the development takes from the edit: the white balance and the image aspect alone. Exposure
//                compensation, Picture Mode, gradation, the ART filters, noise reduction and the Digital
//                Tele-converter are in the record, and the picture does not show them
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { FirmwareError, disasm, runtime } from './hle.mjs';
import { recTaskIds, recWbCache } from '../fw/facts-rec.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { OLYQEWR } from './display.mjs';
import { WAIT_STORM_PER_MS } from './nav.mjs';
import { A } from '../fw/model.mjs';
import { rawPicture } from './rawscene.mjs';
import { bayerAt } from './rawframe.mjs';
import { jpegOfFrame } from './jpeg.mjs';
import { encoderStream, thumbStream } from './rec.mjs';
import { openWindow } from './rawnoise.mjs';

export const RAW_EDIT = { command: 16, screen: 4099, screen2: 4102, sum: 4101, files: [4097, 4100, 4106], cpu2: 4097, usb: 4115,
  shot_at: 8, count_at: 124, max: 4 };
export const FULL_SCALE = 4095, YC422 = 3074, NO_KEY = 0xFFFFFFFF, ASPECT_NEAR = 0.01;
// Whether REC gives a packet (a0) to CPU 2 (D: 1 for Mode 4097 with the record's +38006 of 0, as here): REC_MAIN
// (0x50539a78) then puts it in the ring of REC_PREPRO_STLNML in place of REC_PREPRO's queue, and REC_IMAGE (0x505422f2)
// asks again about REC_FILE's
const TO_CPU2 = A(0x5054CA14);
const POOL_MODE = A(0x5054AFA8);
const SLICE_MS = 20, LIMIT_MS = 120000;

// The picture [w, h, rows] of w x h pixels of the frame: rawPicture's, or where the frame has fewer quads than that
// (the 20 MP picture for the screen), its picture at half the size with each pixel four times
export function developed(data, G, [w, h], levels) {
  if (w <= G.crop[0] / 2 && h <= G.crop[1] / 2) return rawPicture(data, G, [w, h], levels);
  const [hw, hh, rows] = rawPicture(data, G, [w / 2, h / 2], levels);
  const wide = rows.map((row) => {
    const out = new Uint8Array(2 * w);
    for (let x = 0; x < hw; x++) { const c = 2 * (x & ~1); out[4 * x] = out[4 * x + 2] = row[2 * x]; out[4 * x + 1] = row[c + 1]; out[4 * x + 3] = row[c + 3]; }
    return out;
  });
  return [w, h, Array.from({ length: 2 * hh }, (_, y) => wide[y >> 1])];
}

export class RawEdit {
  // ca: the camera application's CamApp, rec: the RecFile
  constructor(ca, rec) {
    this.ca = ca; this.rec = rec; this.s = ca.s; this.lab = ca.s.lab;
    this.tids = null;              // REC's tasks of H-RECEDIT
    this.asks = [];                // the requests REC has not done: {mode, block, shots, post}, the first the one run() is at
    this.posting = false;          // run() posts one to REC's queue
    this.runs = [];                // each one's {mode, shots, levels, size, files}
  }
  // the request of the block at `block` with the Mode `mode`, as the module sends or posts it: kept for run(), the
  // message left to REC's queue. No call of the firmware's functions here: a task of its own is running
  take(mode, block) {
    const u32 = (o) => this.lab.sim.u32(block + o) >>> 0, no = (why) => { throw new FirmwareError(`S-RAWDEV: Mode ${mode}: ${why} (docs/hle-gaps/4.8.md 4.8.60)`); };
    if (this.asks.at(-1)?.block === block && !this.asks.at(-1).post) return;      // (the synchronous send's own post of it)
    const n = mode === RAW_EDIT.sum ? u32(RAW_EDIT.count_at) & 0xFFFF : 0;
    if (n > RAW_EDIT.max || (mode === RAW_EDIT.sum && n < 1)) no(`${n} sources, 1 to ${RAW_EDIT.max} are read`);
    const ask = { mode, block, shots: Array.from({ length: n + 1 }, (_, k) => u32(RAW_EDIT.shot_at + 4 * k)), post: null };
    this.asks.push(ask);                                                         // (after another, whose reply the module has while run() waits)
    this.ca.log.push(['rawedit', `the play module asks REC for Mode ${mode}, the shot ${ask.shots.join(', of ')}`]);
  }
  // its post to REC's queue, by the synchronous send or the module: taken off (OlyQeWr answers E_OK), and posted by
  // run() with S-RAWDEV's hooks in place, since REC_MAIN would take it at once. desc: OlyQeWr's {message, size}
  hold(queue, desc) { this.asks.at(-1).post = { queue, desc }; }
  // REC's own tasks on the request, to its reply and until each waits again
  run() {
    const { mode, shots, post } = this.asks[0], { rec, lab } = this, { sim } = lab, who = `S-RAWDEV: Mode ${mode} of the shot ${shots[0]}`;
    if (!rec.started) this.bring_up();
    const G = rec.raw_geometry(), F = rec.sum_fields();
    if (!G || F.skip) throw new FirmwareError(`${who}: ${rec.raw_skip ?? F.skip} (docs/hle-gaps/4.8.md 4.8.60)`);
    const run = { mode, shots, who, G, F, reply: null, levels: null, size: null, files: [], stats: 0, records: shots.map((id) => lab.call(rec.shot.record.fn, { d0: id }, null, null, 2000000).a0 >>> 0), address: bayerAt(lab, { id: shots[0] }, G).address };
    // (the files' frames are as a multiple exposure's: nothing for unit 11 to correct; a file without a clip level, as
    // those the lab wrote before its stills had their levels, is at full scale, A-RAWSCENE-1: rec.mjs multi_prepare)
    for (const x of run.records.slice(mode === RAW_EDIT.sum ? 1 : 0)) {
      if (mode === RAW_EDIT.sum) sim.write(x + F.corrected, Uint8Array.of(1));
      const c = sim.read(x + F.clip, 2);
      if (!(c[0] | c[1])) { sim.write(x + F.clip, pack('<H', FULL_SCALE)); rec.ran.add('A-RAWSCENE-1'); }
    }
    for (const id of mode === RAW_EDIT.sum ? shots.slice(1) : shots) {
      const why = rec.other_frame(bayerAt(lab, { id }, G).address);
      if (why) throw new FirmwareError(`${who}: ${why} (docs/hle-gaps/4.8.md 4.8.60)`);
    }
    // (REC_RAWNR has the noise reduction run over a frame whose record does not say that it was: S-RAWNR, 4.3.121)
    const unit11 = sim.m.devices.imgpro11, noise0 = unit11?.noise_runs ?? 0;
    if (unit11) openWindow(lab);
    const apart = this.cache_apart(run.records), hooked = this.hooks(run), e0 = lab.kernel.errors.length;
    try {
      this.start();
      this.s.settle(who);                                                          // (each to its queue)
      if (!post) throw new FirmwareError(`${who}: the request did not reach REC's queue`);
      let rc = null;
      this.posting = true;
      try { rc = lab.call(OLYQEWR, { d0: post.queue, d1: 0xFFFFFFFF, a0: lab.alloc(post.desc, 4) }, null, null, 2000000).d0; } finally { this.posting = false; }
      if (rc !== 0) throw new FirmwareError(`${who}: the post to REC's queue ${post.queue} returned ${rc}`);
      for (const t0 = lab.lab_time(); ;) {
        this.s.settle(who);
        if (run.reply !== null && [...this.tids, rec.image.task.id, rec.R.task.id].every((t) => rec.waiting(t))) break;
        if (lab.lab_time() - t0 > LIMIT_MS * 1e6) throw new FirmwareError(`${who}: no reply from REC after ${LIMIT_MS} ms of lab time (its error logs: ${rec.logged(e0).map(([c]) => h8(c)).join(' ') || 'none'})`);
        lab.step_storm += Math.ceil(SLICE_MS * WAIT_STORM_PER_MS);                   // (a wait's slice, nav.mjs wait_until)
        lab.elapse(SLICE_MS, who);
      }
    } finally { for (const a of hooked) lab.hooks.delete(runtime(a)); apart(); this.asks.shift(); }
    if (run.reply !== 0) throw new FirmwareError(`${who}: REC replied 0x${run.reply.toString(16)} (its error logs: ${rec.logged(e0).map(([c]) => h8(c)).join(' ') || 'none'})`);
    rec.noise_ran(noise0);
    if (run.files.length) { this.s.storage.rec_files(run.files); this.ca.log.push(['rawedit', `REC wrote ${run.files.map((f) => f.path).join(', ')}`]); }
    this.runs.push(run);
  }
  // H-RECEDIT: the slots of REC's white-balance cache under a key of the records' (facts-rec.mjs recWbCache) out of the
  // request's reach: their keys NO_KEY, which no masked key equals. Returns the function for its end, which takes the
  // request's own slots out of the shots' reach the same way and gives the others their keys back
  cache_apart(records) {
    const { sim, image } = this.lab, C = ruleOf(image, 'recWbCache', () => recWbCache(image));
    if (C.skip) throw new FirmwareError(`H-RECEDIT: ${C.skip}`);
    const at = Array.from({ length: C.slots }, (_, n) => C.base + C.stride * n + C.key), put = (a, k) => sim.write(a, pack('<I', k));
    const taken = () => { const keys = new Set(records.map((x) => sim.u32(x + C.record) & 0xFFFF)); return at.map((a) => [a, sim.u32(a) >>> 0]).filter(([, k]) => keys.has(k)); };
    const shots = taken();
    for (const [a] of shots) put(a, NO_KEY);
    return () => {
      const left = shots.filter(([a]) => sim.u32(a) >>> 0 === NO_KEY);                // (the others have a block of the request's)
      for (const [a] of taken()) put(a, NO_KEY);
      for (const [a, k] of left) put(a, k);
    };
  }
  // REC's inits (H-RECINIT and its siblings) in a session that has recorded nothing: on the camera they ran in the boot,
  // where REC's decision of MM's mode (POOL_MODE, from the first-use init 0x5054b00d) found no block in use. Here the
  // application has set the mode for the edit (0x505357e3, 1) and the module holds blocks of its pool (0x2671800 bytes),
  // so that a switch back would leave MM refusing every request until they are free (its flag 2, the log 0x08020004: X).
  // So the init's decision is left out: the mode is the one the application chose after it
  bring_up() {
    this.lab.hook(POOL_MODE, (h, r) => h.finish(r), 'H-RECEDIT');
    try { this.rec.bring_up(); } finally { this.lab.hooks.delete(runtime(POOL_MODE)); }
  }
  // H-RECEDIT
  start() {
    if (this.tids) return;
    const { lab, rec } = this, T = ruleOf(lab.image, 'recTaskIds', () => recTaskIds(lab.image)), tasks = lab.nk.tasks();
    if (T.skip) throw new FirmwareError(`H-RECEDIT: ${T.skip}`);
    this.tids = [];
    for (const [name, tid] of [['REC_MAIN', T.main], ['REC_PREPRO', T.prepro], ['REC_RAWNR', T.rawnr]]) {
      if (tid === null) continue;
      this.tids.push(tid);
      if (rec.sound_tids.includes(tid) || rec.rawnr?.tid === tid) continue;        // (H-RECSOUND runs REC_MAIN already, H-RECRAWNR REC_RAWNR)
      if (!tasks.has(tid)) throw new FirmwareError(`H-RECEDIT: ${name} (task ${tid}) is not in the kernel's table`);
      lab.lt.allow.add(tasks.get(tid)[0]);
      const [rc] = lab.nk.svc('act_tsk', { d0: tid });
      if (rc !== 0) throw new FirmwareError(`H-RECEDIT: act_tsk(${tid}) for ${name} = ${rc}`);
      rec.edit_tids.push(tid);
    }
    rec.ran.add('H-RECEDIT');
  }
  // S-RAWDEV's places in the image library's request, as S-JPEGENC's (rec.mjs image_native): the parameter set skipped
  // with the status 0, the run returning 0 with the picture made, and for a file rec_ImgPro_Jpeg_Result's records and
  // Size. Returns the addresses hooked
  hooks(run) {
    const { lab, rec } = this, { sim } = lab, I = rec.image, E = I.encode, P = rec.R.packet.fields, J = rec.R.jpeg, M = J.image, T = rec.jpeg_tail(), { F } = run, hooked = [];
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; }, u32 = (a) => sim.u32(a) >>> 0, bus = sim.m.devices.bus;
    const hook = (a, fn, name) => { lab.hook(a, fn, name); hooked.push(a); };
    const image = (at) => (M.record ? u32(at + M.record.at) : at);
    const ours = (at, what) => { if (u16(at + P.Mode) !== run.mode) throw new FirmwareError(`${run.who}: ${what} on a packet of the Mode ${u16(at + P.Mode)}`); };
    // (a destination record: +0 the address, then the format, the pitch in pixels, the width at T.w and the height; X: +8
    // to +14 on E143, 12 bytes further on E146 and E147)
    const dest = (at, k) => { const a = (u32(image(at) + E.id) + T.ctx + T.base + T.size * k) >>> 0; return { at: a, addr: u32(a), format: u16(a + T.w - 4), pitch: u16(a + T.w - 2), w: u16(a + T.w), h: u16(a + T.h) }; };
    let stream = null;
    hook(E.set_call, (h, r) => { ours(u32(r.sp + E.packet), 'the parameter set'); h.skip_call({ ...r, d0: 0 }); }, 'S-RAWDEV');
    hook(E.run, (h, r) => {
      const at = r.a0 >>> 0, x = u32(at + P.pExifParam), four = (o) => [0, 2, 4, 6].map((k) => u16(x + o + k));
      ours(at, 'the run');
      const black = four(F.black), wb = four(F.gain), white = u16(x + F.clip);
      if (black.some((v) => v !== black[0]) || wb.includes(0) || 4 * white <= black[0] || white > FULL_SCALE) throw new FirmwareError(`${run.who}: the record's black levels ${black.join(' ')}, gains ${wb.join(' ')} and clip level ${white}`);
      const levels = run.levels = { black: black[0] / 4, white, wb }, file = RAW_EDIT.files.includes(run.mode), d = dest(at, file ? sim.read(image(at) + T.prim, 1)[0] : 0);
      const data = new Uint8Array(run.G.stride / 10 * 16 * run.G.height), size = file ? rec.picture_size(sim.read(at + P.ImgAspect, 1)[0]) : [d.w, d.h];
      if (Math.abs(size[0] * d.h / (size[1] * d.w) - 1) > ASPECT_NEAR) throw new FirmwareError(`${run.who}: its file is ${d.w} x ${d.h}, the lab's picture at its aspect ${size.join(' x ')}`);
      bus.read(run.address, data);
      const picture = developed(data, run.G, size, levels);
      if (file) stream = encoderStream(jpegOfFrame(picture, this.ca.play_native ? { dht: this.ca.play_native.dht } : {}));   // A-JPEGDHT-1
      else {
        if (d.format !== YC422 || d.pitch < d.w || !bus.span(d.addr, 2 * d.pitch * d.h)) throw new FirmwareError(`${run.who}: its destination is ${d.w} x ${d.h}, the pitch ${d.pitch}, the format ${d.format}, at ${h8(d.addr)}`);
        picture[2].forEach((row, y) => bus.write(d.addr + 2 * d.pitch * y, row));
      }
      run.size = size;
      for (const n of ['S-RAWDEV', 'A-RAWDEV-1']) rec.ran.add(n);
      h.finish(r, { d0: 0 });
    }, 'S-RAWDEV');
    hook(E.result, (h, r) => {
      const at = r.a0 >>> 0, img = image(at), addr = u32(img + M.addr), [p, t] = [T.prim, T.thumb].map((k) => dest(at, sim.read(img + k, 1)[0])), thumb = t.w && t.h ? thumbStream(stream, t.w, t.h) : null;
      ours(at, 'rec_ImgPro_Jpeg_Result');
      if (p.addr !== addr + J.header || !thumb || t.addr < addr || t.addr + thumb.length > addr + J.header) throw new FirmwareError(`${run.who}: the JPEG's places: the primary's ${h8(p.addr)}, Addr ${h8(addr)} + ${J.header}; the thumbnail's ${h8(t.addr)}, ${t.w} x ${t.h}`);
      for (const [q, b] of [[p, stream], [t, thumb]]) { sim.write(q.addr, b); sim.write(q.at + T.len, pack('<I', b.length)); }
      rec.ran.add('S-JPEGENC');
      lab.passthrough(r);
    }, 'S-JPEGENC');
    hook(T.start, (h, r) => {
      const at = u32(r.sp + T.packet);
      ours(at, "rec_ImgPro_Jpeg_Result's PlayPic test");
      sim.write(image(at) + M.size, pack('<I', J.header + stream.length));
      sim.set_registers({ ...r, ...Object.fromEntries(T.zero.map((d) => [d, 0])), pc: runtime(T.resume), fault: 0 });
    }, 'S-JPEGENC');
    let asked = false;
    if (run.mode === RAW_EDIT.cpu2) hook(TO_CPU2, (h, r) => {                      // REC_MAIN's question, the first; REC_IMAGE's is its own
      if (asked) return lab.passthrough(r);
      ours(r.a0 >>> 0, "REC_MAIN's choice of the core");
      asked = true;
      return h.finish(r, { d0: 0 });
    }, 'H-RECEDIT');
    if (run.mode === RAW_EDIT.sum) for (const a of [F.thumb, F.stats]) hook(a, (h, r) => { run.stats += 1; rec.ran.add('S-SUMSTAT'); h.finish(r, { d0: 0 }); }, 'S-SUMSTAT');
    if (RAW_EDIT.files.includes(run.mode)) { rec.watch_files(run.files); hooked.push(rec.st.f.fileclbk.reply); }
    lab.observe(I.reply.fn, (l, r) => { if (u32((r.a0 >>> 0) + P.HandleTarget) && u16((r.a0 >>> 0) + P.Mode) === run.mode) run.reply = r.d0 & 0xFFFF; }, 'obs-rec-reply');
    hooked.push(I.reply.fn);
    return hooked;
  }
}
