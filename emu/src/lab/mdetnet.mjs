// --dml net and auto (docs/hle-gaps/4.6.md 4.6.42): S-DML's records computed from the picture by the subject network the
// user's firmware has, in place of S-SCENE's own subjects (mdet.mjs records()). The network is src/dev/dmlnet.mjs; its
// weights are the kind's learning item, which the firmware has loaded onto the bus (S-RESNAND), and its form is the
// register image MDET's driver wrote for the run. Here is what the lab gives it, the picture, and what keeps it cheap.
//
//   scene   the default: the scene's own subjects, each at its own place, whatever the drawing looks like
//   net     the network at every offer: what it finds in the picture of the live view, and nothing else
//   auto    the network for a picture of the user's own (the preset photo) in which no subject is marked, where the
//           scene has nothing to say; the scene's subjects otherwise. With marks the marks are the user's word
//
// The picture: S-SCENE's frame at the offer's scene time through the live view's window, rendered at 640 across and laid
// into MDET's 640 x 480 frame by the way DISP_FRAME draws that frame's places on the panel, taken back (subject.mjs
// placer(), the transform the scene's boxes take), black where it shows nothing (I: MDET's frame is 640 x 480 at every
// aspect with the image letterboxed in it, docs/om1-subject-spec.md 5.1); a movie's offer has the rows of the image
// alone (mdet.mjs MOVIE_ROWS). It is drawn at the offer, on the lab's side; the network runs at the engine's start,
// when its registers are there. The noise's seed is the scene's own or, for one that moves, its step: a --replay has
// the same picture at the same offer.
//
// A run costs one to two seconds of the computer's time and is made once for each picture, kind and register image, the
// last KEPT of them kept: a scene that stands still costs one a kind, one that moves 15 a lab second. The lab leaves
// none out and smooths nothing: hits, losses and blinking are MDET's. A host that shows the picture hears of each run
// before it and after it (env.onSubjectRun(true or false)), since the lab stands meanwhile. The run cannot go on beside
// the lab: its answer is due RUN_NS (10 ms, A-DML-1) of lab time after its start, so the lab would stand all the same.
import { CLASSES } from '../dev/dml.mjs';
import { DmlNetError, PIC_ROWS, netKey, runNet, stagesOf } from '../dev/dmlnet.mjs';
import { FirmwareError } from './hle.mjs';
import * as SC from './scene.mjs';
import { giveBack } from '../util/bytes.mjs';

export const DML_CHOICES = ['scene', 'net', 'auto'];
const KEPT = 8;                                   // H: the runs whose records are kept
const FRAME_W = 640, FRAME_H = 480, BLACK = [0, 128];

// A picture, w x h of YCbCr 4:2:2 rows (Y0 Cb Y1 Cr; scene.mjs renderFrame), laid into a frame of 640 x rows whose
// first row is MDET's row `top`: at MDET's place m of the axis k the picture's fraction at[k].from + at[k].per m, inside
// at[k].clip. Linear in the luma, the nearest pair in the colour; black outside
export function laid([w, h, lines], rows, top, at) {
  const out = new Uint8Array(2 * FRAME_W * rows);
  const axis = (n, first, size, { from, per, clip }) => Array.from({ length: n }, (_, i) => {
    const m = i + first + 0.5, f = from + per * m;
    if (m < clip[0] || m > clip[1] || f < 0 || f > 1) return null;
    const p = Math.min(size - 1, Math.max(0, f * size - 0.5)), a = Math.min(size - 1, Math.floor(p + 1e-6));
    return { a, b: Math.min(size - 1, a + 1), share: Math.max(0, p - a), near: Math.min(size - 1, Math.floor(f * size)) };
  });
  const xs = axis(FRAME_W, 0, w, at[0]), ys = axis(rows, top, h, at[1]);
  for (let y = 0, o = 0; y < rows; y++) {
    const v = ys[y];
    for (let x = 0; x < FRAME_W; x++, o += 2) {
      const u = xs[x], c = xs[x & ~1] ?? u;
      if (!u || !v) { [out[o], out[o + 1]] = BLACK; continue; }
      const p = lines[v.a], q = lines[v.b], mix = (l) => (1 - u.share) * l[2 * u.a] + u.share * l[2 * u.b];
      out[o] = Math.round((1 - v.share) * mix(p) + v.share * mix(q));
      out[o + 1] = lines[v.near][4 * (c.near >> 1) + 1 + 2 * (x & 1)];
    }
  }
  return out;
}

export class MdetNet {
  // mdet: the MdetDl; mode: net or auto
  constructor(mdet, mode) {
    this.mdet = mdet; this.mode = mode;
    this.runs = 0;              // runs of the network
    this.reused = 0;            // engine runs answered by the last one's result
    this.picture = null;        // the last offer's: {key, rows, yc, axes, aspect, window, t}
    this.before = null;         // the last one of another form (a turn of the dial finds an offer still on its way)
    this.stages = null;         // {key, stages} of the kind's item, kept from run to run of a scene that moves (18 MB)
    this.found = null;          // {key, records}, the last one's
    this.kept = [];             // the last KEPT of them, the newest first
  }
  get used() { return this.runs > 0; }
  // whether the network answers for the scene there is now
  on() {
    const sc = this.mdet.s.scene;
    return this.mode === 'net' || (sc.preset === 'photo' && !sc.layers.some((l) => l.marks?.length || l.subject));
  }
  // The picture of an offer of `rows` rows at the scene's step
  prepare({ step, t }, rows) {
    const { mdet } = this, s = mdet.s, sc = s.scene;
    if (mdet.unloaded) throw new FirmwareError(`--dml ${this.mode}: the learning data of subject detection is not there (S-LEARNDATA): the network has no weights without the user's .BIN or its unpacked NAND blocks`);
    const { height: aspect, axes } = mdet.camapp.subject.placer(), window = s.lv_window(), moves = SC.moves(sc);
    const key = JSON.stringify([SC.sceneKey(sc), window, axes, rows, moves ? step : null]);
    if (this.picture?.key === key) return;
    if (this.picture && this.picture.rows !== rows) this.before = this.picture;
    const drawn = SC.renderFrame(sc, FRAME_W, 2 * Math.round(FRAME_W * aspect / 2), t, moves ? step : SC.stillSeed(sc), 1, window);
    this.picture = { key, rows, yc: laid(drawn, rows, (FRAME_H - rows) / 2, axes), axes, aspect, window, t };
  }
  // The records of a run by its registers (S-DML's source), those of the classes MDET reads
  records(reg) {
    const { mdet } = this, rows = reg(PIC_ROWS), picture = this.before?.rows === rows && this.picture.rows !== rows ? this.before : this.picture, L = mdet.f.learning, item = mdet.loads.at(-1), form = `${item} ${netKey(reg)}`, key = `${form} ${picture.key}`;
    const was = this.kept.find((k) => k.key === key);
    if (was) { this.found = was; this.reused += 1; return was.records; }
    const tell = mdet.s.env.onSubjectRun;
    tell?.(true);
    try {
      if (this.stages?.key !== form) {
        this.stages = null;     // (one kind's at a time)
        const bytes = new Uint8Array(L.size);
        mdet.lab().sim.m.devices.bus.read(L.dest, bytes);
        this.stages = { key: form, stages: stagesOf(reg, new Int16Array(bytes.buffer), L.dest) };
        giveBack(bytes);
      }
      this.found = { key, records: runNet(reg, this.stages.stages, picture.yc).filter((r) => r.cls < CLASSES) };
    } catch (e) { throw e instanceof DmlNetError ? new FirmwareError(e.message) : e; } finally { tell?.(false); }
    if (!SC.moves(mdet.s.scene)) this.stages = null;
    this.kept = [this.found, ...this.kept].slice(0, KEPT);
    this.runs += 1;
    return this.found.records;
  }
  // The distance (m) of what the picture shows at a place of MDET's frame, for S-SCENE's focus: the layer there, as
  // under the AF point (scene.mjs focusAt), or null
  depth_at(place) {
    const { axes, aspect, window, t } = this.picture;
    return SC.focusAt({ ...this.mdet.s.scene, af_point: place.map((m, k) => axes[k].from + axes[k].per * m) }, t, aspect, window);
  }
  status() { return { mode: this.mode, runs: this.runs, reused: this.reused, records: this.found?.records ?? [] }; }
}
