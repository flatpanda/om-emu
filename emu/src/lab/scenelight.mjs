// S-SCENEWB, A-SCENELIGHT-1, A-SCENELIGHT-2, H-IMGPRECON (docs/hle-gaps/4.3.md 4.3.117): the scene's light with a
// colour (scene:light=2850K; off by default), and the firmware's own white balance finding it. E143's addresses, D
// unless tagged:
//   the evaluation  0x503909cf (a0 the work record: +0 the thumbnail's address, +4 the shot's record, +16.. the
//                   exposure, +36 and +37 the size's index and table), called for a still (0x50538486), for the first
//                   frame of a series on CPU 2 (0x50538666), for one-touch white balance (IMG_PRECON, 0x505380b4) and
//                   for the live view (WB_MOV, 0x5046bd5a, 0x5046c162, 0x5046c523). It loops over the columns 0 to the
//                   size row's third word (0x50391625, 0x50393a4d; to the context's +124: 85 of a stride of 128) and takes a
//                   sample's R / G and B / G, compared with 32768 / a preset's gain (the context's +1700..): 0 the
//                   black level it scales from the record, the full scale the 14 bits' 16383 by the same factor
//                   (rawframe.mjs thumbScale)
//   S-SCENEWB       at its entry, for a shot whose view has a light: the thumbnail's four planes from S-SCENE's frame
//                   at the capture's exposure, over the columns the evaluation reads; and the exposure it worked with,
//                   for which the record's measured fields (+10542, +10546, +10548, +10552) wait for a writer the lab
//                   does not run: Tv, the gain, Sv and Av as set (+38164, +38172, +38174, +38178). The evaluation takes
//                   the scene's brightness from them, log2(mean / its grey level) + Tv + Av - Sv
//                   (0x50393d65..0x50393dd8), and believes a tungsten light only of a scene that is not bright (X).
//                   Without a light S-RAWTHUMB's pattern stays, and nothing here is installed
//   A-SCENELIGHT-1  (I) the sensor's signal of a white surface under light of the temperature T is R : G : B = 1 /
//                   gR(T) : 1 : 1 / gB(T), with gR and gB the gains the camera has for T: IMG_PRECON's request 1
//                   (0x5039821c, KELVIN: between the rows of its preset table), what the menu's CWB setting takes. So a
//                   picture balanced for its light's own temperature is the one the lab drew before
//   A-SCENELIGHT-2  (I) the level: a grey of 18 % at the exposure the camera meters gives the grey level the evaluation
//                   itself compares its mean with (0x50483d75: 281 of 12 bits, x 4, 0x503939b2), so a white is well
//                   below the sensor's full scale, where a signal stops
//   H-IMGPRECON     IMG_PRECON (task entry 0x50537e85, queue IMG_PRECONE), which USTART5 starts (the call 0x1b behind
//                   0x501ea010; written so because the whole address is a seed that puts USTART5's other sites on E134
//                   and E137 into a look-alike of it) and the lab does not, started at the first one-touch measurement, the end of a capture that TAKE's
//                   flags (0x503c43cf, bit 0) say is one: TAKE_MAIN's request of the measurement (0x503b6e22, command
//                   1) and TAKE_FUNC_CP's of the store in the slot chosen (0x503a855d, command 2) are then its own
//                   work. The application asks REC for no file of such a shot (X), so it gets no picture on the card. A
//                   scene without a light of its own is measured as one under FLASH_K (I: daylight)
// The gains the firmware leaves in the shot's record (rec.mjs H-RECWB) then colour the shot's picture: each view holds
// light = {K, ambient, flash, gains} (scene.mjs). The live view and movies have WB_MOV's gains (livewb.mjs)
import { A, MODEL, isUnmapped } from '../fw/model.mjs';
import { runtime, FirmwareError, disasm } from './hle.mjs';
import { queueIds } from '../fw/facts-play.mjs';
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { thumbScale, thumbPattern } from './rawframe.mjs';
import { sensorLight, FLASH_K, MID_GREY } from './scene.mjs';
import { LiveWB, liveWbRefusal } from './livewb.mjs';
import { OLD_WB, OldLiveWB, oldWbRefusal } from './livewbold.mjs';

export class SceneLightError extends FirmwareError {}

const EVAL = 0x503909CF, KELVIN = 0x5039821C, GREY = 0x50483D75, PRECON = 0x50537E85, FLAGS = 0x503C43CF, NAMES = 0x51A220B2;
const WORK = { thumb: 0, record: 4, gain: 18, sv: 20, tv: 22, av: 24, index: 36, table: 37 };
const FULL = 16383, UNITY = 128, DORMANT = 0x10, WAITING = 4, LIMIT = 2000000;
const u16 = (sim, a) => { const b = sim.read(a >>> 0, 2); return b[0] | b[1] << 8; };

// why this session's body has no light of a scene, or null
export function lightRefusal(s) {
  if (OLD_WB.includes(MODEL)) return oldWbRefusal(s);
  const rec = s.storage?.rec, where = 'docs/hle-gaps/4.3.md 4.3.117';
  if (!s.camapp?.take?.still || !rec) return `the lab follows a light's colour only where TAKE_MAIN's still states run (${s.camapp ? `not on ${MODEL}` : 'the camera application does not run'}; ${where})`;
  if (!rec.wb_geometry()) return `the white-balance step does not run (${rec.wb_skip ?? 'OM_EMU_REC_WB=off'}; ${where})`;
  if (!rec.exposure?.copy) return `where TAKE keeps a shot's exposure is not read on ${MODEL} (${where})`;
  const none = [EVAL, KELVIN, GREY, PRECON, FLAGS].find((a) => isUnmapped(A(a)));
  if (none) return `the port places no ${h8(none)} of E143's on ${MODEL} (${where})`;
  return thumbScale(s.lab.sim).skip ?? null;
}

// whether the shot TAKE_MAIN is taking is a one-touch measurement: bit 0 of the word 0x503c43cf returns
// (`mov (0x62a4cee0),d0; retf`), which 0x503b6e29 tests before it asks IMG_PRECON
export function oneTouch(s) {
  if (OLD_WB.includes(MODEL) || isUnmapped(A(FLAGS))) return false;                // (no still states of TAKE_MAIN's there)
  const { sim } = s.lab, b = sim.read(runtime(A(FLAGS)), 9);
  return b[0] === 0xFC && b[1] === 0xA4 && b[6] === 0xDE && (sim.u32((b[2] | b[3] << 8 | b[4] << 16 | b[5] << 24) >>> 0) & 1) !== 0;
}

export class SceneLight {
  // once a session, when its scene first has a light or a one-touch measurement is taken
  constructor(session) {
    const s = this.s = session, lab = this.lab = s.lab, rec = this.rec = s.storage.rec;
    this.views = new Map();                       // a shot's record -> its capture's view
    this.signals = new Map();
    this.runs = [];                               // the evaluations it filled: {record, K, caller, tv, av, sv}
    if (!rec.started) rec.bring_up();             // (IMG_PRECON's init, which makes the preset table)
    this.scale = thumbScale(lab.sim);
    this.task = null;
    this.live = null;                             // the live view's own white balance (livewb.mjs), where CPU 2 runs WB_MOV
    this.old = OLD_WB.includes(MODEL);            // (E137, E144, E148: the live view's alone, which a still takes over; livewbold.mjs)
    if (this.old) return;
    const at = Object.fromEntries(rec.exposure.copy);
    this.set = { tv: at[6], gain: at[8], sv: at[8] + 2, av: at[10] };      // (the Sv beside its gain: E143 +38174 and +38172, D)
    this.grey = 4 * (lab.call(A(GREY), { d0: 0 }, null, null, LIMIT).d0 & 0xFFFF);
    if (!this.grey || this.grey > FULL) throw new SceneLightError(`A-SCENELIGHT-2: the evaluation's grey level ${h8(A(GREY))} is ${this.grey} of 14 bits`);
    lab.observe(A(EVAL), (l, r) => this.fill(r), 'S-SCENEWB');
  }
  // H-IMGPRECON
  precon() {
    if (this.task !== null) return;
    this.signal(FLASH_K);
    const { s, lab } = this, entry = A(PRECON), take = s.camapp.take;
    this.queue = queueIds(lab.image, A(NAMES), ['IMG_PRECONE']).IMG_PRECONE;
    const ids = [...lab.nk.tasks()].filter(([, [e]]) => e === entry).map(([t]) => t);
    if (ids.length !== 1 || lab.nk.state(ids[0]) !== DORMANT) throw new SceneLightError(`H-IMGPRECON: static tasks with the entry ${h8(entry)}: ${ids.join(', ') || 'none'}, not one dormant`);
    lab.lt.allow.add(entry);
    const [rc] = lab.nk.svc('act_tsk', { d0: ids[0] });
    if (rc !== 0) throw new SceneLightError(`H-IMGPRECON: act_tsk(${ids[0]}) = ${rc}`);
    s.settle('H-IMGPRECON');
    if (lab.nk.state(ids[0]) !== WAITING) throw new SceneLightError(`H-IMGPRECON: IMG_PRECON (task ${ids[0]}) is not waiting on its queue after its start`);
    this.task = lab.nk.tcb(ids[0]);
    take.native.add(this.queue);
  }
  // IMG_PRECON's gains R, B, Gr, Gb for a preset's number (kind 0), a colour temperature (1) or a one-touch slot (2)
  gains_of(kind, value) {
    const { lab } = this, { sim } = lab, out = lab.alloc(new Uint8Array(12), 4), rq = lab.alloc(new Uint8Array(44), 4);
    sim.write(rq, pack('<HHH', kind, 0, value));
    sim.write(rq + 24, pack('<IIIII', out, out + 2, out + 4, out + 6, out + 8));
    lab.call(A(KELVIN), { a0: rq }, null, null, LIMIT);
    return [0, 2, 4, 6].map((o) => u16(sim, out + o));
  }
  // A-SCENELIGHT-1: [R, B] of a white under light of K, G 1
  signal(K) {
    let v = this.signals.get(K);
    if (!v) {
      const [r, b, g, h] = this.gains_of(1, K);
      if (!r || !b || g !== UNITY || h !== UNITY) throw new SceneLightError(`A-SCENELIGHT-1: IMG_PRECON's gains for ${K} K are ${r} ${b} ${g} ${h}`);
      this.signals.set(K, v = [UNITY / r, UNITY / b]);
    }
    return v;
  }
  // both signals of a scene's light, made where the firmware can be called (a one-touch measurement asks in a hook)
  ready(K) { this.signal(K); this.signal(FLASH_K); }
  // the light of the live view's scene set (or changed): its white balance from here
  live_ready() {
    if (this.live === null && this.s.opts.mutant !== 'no-livewb' && (this.old || liveWbRefusal(this.s) === null)) this.live = new (this.old ? OldLiveWB : LiveWB)(this);
    this.live?.lit();
  }
  // the shot's captures: the view's own, or a merge's (their picture is one: the first's thumbnail stands for it)
  parts(view) { return view.merge ?? view.stack ?? [view]; }
  // a capture's view known as the shot whose record is given, before its white balance; false where it has no light. null:
  // a shot without a view, or whose picture gets no colour: TAKE gives its shots' records again, and the view of the
  // earlier shot must neither light this one's evaluation nor get its gains
  know(record, view) {
    if (!view) { this.views.delete(record); return false; }
    for (const v of this.parts(view)) {
      const { light: K } = v.scene;
      if (K) v.light = { K, ambient: this.signal(K), flash: this.signal(FLASH_K), gains: null };
    }
    const has = !!this.parts(view)[0].scene.light;
    if (has) this.views.set(record, view); else this.views.delete(record);
    return has;
  }
  // the gains R, Gr, Gb, B the firmware left in a shot's record: the colour of its picture
  found(record, [r, g, h, b]) {
    const G = (g + h) / 2, view = this.views.get(record);
    if (view) for (const v of this.parts(view)) if (v.light) v.light.gains = [r / G, b / G];
  }
  // S-SCENEWB: at the evaluation's entry
  fill(r) {
    const { lab, scale: T } = this, { sim } = lab, w = r.a0 >>> 0, record = sim.u32(w + WORK.record) >>> 0;
    // (a one-touch measurement: IMG_PRECON's, for the shot TAKE_MAIN is taking, whose record can be an earlier shot's)
    const one = this.task !== null && lab.lt.current() === this.task, ca = this.s.camapp;
    let view = one ? ca.views.get(ca.release) ?? null : this.views.get(record);
    if (one && view) { const K = view.scene.light ?? FLASH_K; view = { ...view, light: { K, ambient: this.signals.get(K), flash: this.signals.get(FLASH_K) } }; }
    if ((!view && !one) || this.s.opts.mutant === 'no-scenewb') return;            // (test_scenelight.mjs's control)
    const first = view && this.parts(view)[0], row = T.sizes[sim.read(w + WORK.table, 1)[0] === 1 ? 1 : 0] + 10 * (sim.read(w + WORK.index, 1)[0] & 15);
    const k = sim.read(w + WORK.index, 1)[0] & 15, S = T.tables[sim.read(w + WORK.table, 1)[0] === 1 ? 1 : 0], [m, n, a] = [S.mul, S.shift, S.pre].map((t) => u16(sim, t + 2 * k));
    if (!first) {                                                                  // (no scene: as rec.mjs rawThumb leaves a picture's)
      sim.write(sim.u32(w + WORK.thumb) >>> 0, thumbPattern(this.rec.raw_geometry(), u16(sim, row), u16(sim, row + 2)));
      this.rec.light_ran(one, false);
      this.runs.push({ record, K: null, one, caller: disasm(r.mdr) });
      return this.log('a one-touch measurement without a scene: S-RAWTHUMB\'s thumbnail');
    }
    const scaled = (v) => ((v >> a) * m) >>> n, stride = u16(sim, row), rows = u16(sim, row + 2), cols = u16(sim, row + 4) + 1;
    const black = [0, 1, 2, 3].map((c) => scaled(u16(sim, record + T.black + 2 * c))), full = scaled(FULL), unit = scaled(this.grey) / MID_GREY;
    if (!first.light.ambient || !first.light.flash) throw new SceneLightError(`S-SCENEWB: no signal for ${first.light.K} K`);
    const L = sensorLight(first, cols, rows), data = new Uint8Array(8 * stride * rows), dv = new DataView(data.buffer);
    [L.R, L.G, L.G, L.B].forEach((p, c) => {
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) dv.setUint16(2 * ((c * rows + y) * stride + x), Math.min(full, black[c] + Math.round(p[y * cols + x] * unit)), true);
    });
    sim.write(sim.u32(w + WORK.thumb) >>> 0, data);
    const e = Object.fromEntries(Object.entries(this.set).map(([key, o]) => [key, u16(sim, record + o)]));
    for (const key of ['tv', 'gain', 'sv', 'av']) sim.write(w + WORK[key], pack('<H', e[key]));
    this.runs.push({ record, K: first.light.K, one, caller: disasm(r.mdr), ...e });
    this.rec.light_ran(one, true);
    this.log(`the thumbnail of a scene under ${first.light.K} K${one ? ' for a one-touch measurement' : ''}`);
  }
  log(what) { this.s.camapp.log.push(['rec', `S-SCENEWB: ${what}`]); }
}
