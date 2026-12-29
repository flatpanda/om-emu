// S-WBFRAME, A-WBFRAME-1, A-WBMOV-1, A-LIVEWB-1 (docs/hle-gaps/4.3.md 4.3.125): the white balance of the live view and of
// movies, for a scene whose light has a colour (scenelight.mjs), found by the firmware's own task WB_MOV on CPU 2.
// E143's addresses, D unless tagged:
//   WB_MOV          (0x200f, loop 0x5046aab2, context 0xa32eddbc, its state 0xa32ede8c) evaluates the picture of the last
//                   sensor frame: at TAKE's command 1, then at its own commands 4 and 5, which its two timers send it
//                   (0x5046cf39) every 400 and 200 ms. Each evaluation asks 0x5042de08 for a block of data about that
//                   frame. The first pair of gains stands at once; after it 0x5046c718 moves the gains in use a limited
//                   step at a time toward the measured ones (0xa32ede50 R, +2 B, +4 Gr, +6 Gb)
//   the picture     MVR's 0x5044f338 (d0 the mode of the white balance setting, a0 four sets of 28 bytes for the gains,
//                   a1 the frame's record, d1 the frame's settings) gives each live view and movie frame its gains by
//                   0x5046ac35: WB_MOV's in auto, a preset's, CWB's or a one-touch slot's by IMG_PRECON otherwise
//   S-WBFRAME       the frame: MVR's record of it (0xa32ed128) and its thumbnail are the image hardware's work, which
//                   the lab does not run, so 0x5042de08 answers 0x9d11, no frame. While the live view shows a scene with
//                   a light it answers with a block for the scene as the view has it: the thumbnail's four planes as
//                   S-SCENEWB fills a still's, the size row of the frame's kind (0x5043ab46, 0x50436cea), the
//                   sensitivity, the exposure and whether the frame is a movie's
//   A-WBFRAME-1     (I) what the lab gives that frame: the through's code 0 at a still, the movie sizes' codes of
//                   A-THRSRC-3; no black level (the four at +20 are 0, and the planes start there); the metered grey at
//                   the level WB_MOV compares its mean with (0x50483d8a, as A-SCENELIGHT-2); the exposure so that the
//                   scene has the brightness EXP plans it with; every other word 0. The handle is 0, which the release
//                   0x5042deea takes for nothing to release
//   A-WBMOV-1       the two timers: SC_TTIMER counts them in ticks of 25 ms (its rows 0xa32d6d5c, 16 bytes each: the
//                   core, the ticks, the function, its argument; the busy bits 0xa32d6f5c), and runs only with --sleep on
//                   (H-TTIMER). Without it the lab runs these two rows out by lab time as that task does: the row free,
//                   its bit cleared, the function called on CPU 2 by CREQ. The other rows stay as they were. With --sleep
//                   on the task itself runs them out, and the lab only asks every 200 ms for the gains it came to
//   A-LIVEWB-1      (I) the picture takes a new pair of gains at once, all of it; and the frame's record that 0x5044f338
//                   asks for its kind and sensitivity has the frame's code alone
// Nothing here is made before a scene has a light. A session without CPU 2's tasks (--cpu2 off) or with S-TAKEREQ's answers
// for WB_MOV has the live view as before, drawn as if balanced
import { A, isUnmapped } from '../fw/model.mjs';
import { runtime, FirmwareError } from './hle.mjs';
import { pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { frameFormat } from '../fw/facts-rec.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { exposureOf, sceneKey, sensorLight, FLASH_K, MID_GREY } from './scene.mjs';
import { CREQ } from './cpu2.mjs';
import { THROUGH, throughMovie } from './mvrec.mjs';

export class LiveWbError extends FirmwareError {}

const FRAME = 0x5042DE08, TIMER = 0x5046CF39, ROWS = 0xA32D6D5C, BUSY = 0xA32D6F5C, KIND = 0x5043AB46, SIZE = 0x50436CEA, GAINS = 0x5044F338,
  MODE = 0x5044D204, GREY = 0x50483D8A, GET = 0x500417DA, STATE = 0xA32EDE8C;
const ROW = 16, ROW_COUNT = 32, TICK_NS = 25e6, CORE = 2, CREQ_FRAME = [0xF0, 0x38], LIMIT = 2000000, UNITY = 128, FULL = 16383;
// 0x5044f338's settings: two of the frame's own (the byte's place in them, the setting)
const FRAME_SET = [[41, 17665], [42, 37297]], SET_BYTES = 64, RECORD = 768, RATE = 60, POLL_NS = 200e6, RECORD_CODE = 4, OUT = 4 * 28;
// the data block 0x50435ae0 makes: its bytes and the places of what the lab gives
const DATA = { bytes: 56, address: 4, row: 8, sv: 10, exposure: 14, movie: 16 }, ROW_VALID = 0x10, STILL_CODE = 0, EV_ZERO = 5;
export const u16 = (sim, a) => { const b = sim.read(a >>> 0, 2); return b[0] | b[1] << 8; };

// why the live view of this session has no white balance of its own, or null
export function liveWbRefusal(s) {
  if (!s.cpu2?.take_queues?.size) return 'WB_MOV does not run';
  const none = [FRAME, TIMER, ROWS, BUSY, KIND, SIZE, GAINS, MODE, GREY, STATE].find((a) => isUnmapped(A(a)));
  return none ? `the port places no ${h8(none)}` : null;
}

// the light of a session's live view and of a movie's pictures as the camera's gains have it (scene.mjs renderFrame), null
// without one; and the scene's key with it: what those pictures change with
export const liveLight = (s) => s.scene_light?.live?.view() ?? null;
export function liveKey(s, sc) { const light = liveLight(s); return light ? `${sceneKey(sc)} ${light.K} ${light.gains}` : sceneKey(sc); }
// A-WBMOVOLD-1: on E137, E144 and E148 a capture's view has the live view's light and gains (livewbold.mjs); elsewhere its
// shot's own evaluation gives them (rec.mjs light_wb)
export function shotLight(s) { const light = s.scene_light?.old ? liveLight(s) : null; return light ? { light } : {}; }

export class LiveWB {
  constructor(light) {
    const s = this.s = light.s;
    this.light = light; this.lab = s.lab;
    this.rows = new Map();                        // a frame's code -> the size row 0x50436cea gives it
    this.due = new Map();                         // a timer row's argument -> [its ticks, the lab time it runs out]
    this.gains = null;                            // [R / G, B / G] of the live view's frames now
    this.frames = 0; this.fired = 0; this.changed = 0; this.acts = 0; this.runs = [];
    this.asked = 0; this.running = false;         // (livewbold.mjs)
    this.next_ask = 0;                            // SC_TTIMER runs: the lab time of the next look at the gains
    this.install();
  }
  install() {
    const { s } = this;
    this.format = ruleOf(s.lab.image, 'frameFormat', () => frameFormat(s.lab.image));   // (null on E143)
    this.prepare();
    s.cpu2.add_stops([[runtime(A(FRAME)), 'S-WBFRAME', (api) => this.frame({ R: api.R, read: api.read, write: api.write, done: () => s.cpu2.finish(api, 0) })]]);
  }
  call(fn, regs = {}) { return this.lab.call(fn, regs, null, null, LIMIT); }
  live() { return !!this.s.scene?.light && this.s.scene.liveview && !this.s.through_off; }
  // H-TTIMER: SC_TTIMER's task runs (sleep.mjs, --sleep on) and counts WB_MOV's timers itself
  native_timer() { return (this.s.sleep?.tid ?? null) !== null; }
  movie() { return throughMovie(this.lab.sim); }
  code() {
    if (!this.movie()) return STILL_CODE;
    const ca = this.s.camapp, size = ca.movie_size(ca.movie_speed().mode), code = THROUGH.codes[size];
    if (code === undefined) throw new LiveWbError(`A-WBFRAME-1: a movie frame of the size code ${size}: no frame code read for it`);
    return code;
  }
  // the frame's kind on E146 and E147: TAKE_MOV asks the movie module for it (mvrec.mjs frame_code) and keeps it in the
  // record at +718, where the block's maker reads it; E143 works it out of the record each time (0x5043ab46)
  format_of(code) {
    const ask = new Uint8Array(16);
    ask[0] = code; ask[8] = RATE;
    return this.call(this.format.format, { a0: this.lab.alloc(ask, 4) }).d0 & 0xFF;
  }
  record(code) {
    const rec = new Uint8Array(RECORD);
    rec[RECORD_CODE] = code;
    if (this.format) rec[this.format.at] = this.format_of(code);
    return this.lab.alloc(rec, 4);
  }
  // what the frame needs from the firmware's functions, asked where they may be called: on CPU 0, outside CPU 2's run
  prepare() {
    const { lab } = this, code = this.code();
    this.grey = 4 * (this.call(A(GREY), { d0: 0 }).d0 & 0xFFFF);
    if (!this.grey || this.grey > FULL) throw new LiveWbError(`A-WBFRAME-1: WB_MOV's grey level is ${this.grey} of 14 bits`);
    if (!this.rows.has(code)) {
      const kind = this.format ? this.format_of(code) : this.call(A(KIND), { a0: this.record(code) }).d0 & 0xFF;
      const row = this.call(A(SIZE), { d0: kind }).d0 & 0xFF;
      if (!(row & ROW_VALID)) throw new LiveWbError(`A-WBFRAME-1: a frame of the code ${code} has no thumbnail (its size row ${row})`);
      this.rows.set(code, row);
    }
    this.now = { code, movie: code !== STILL_CODE, row: this.rows.get(code) };
  }
  // S-WBFRAME: core 2 at 0x5042de08's entry, a0 the block. Without a light, or in a movie before the lab has asked what its
  // frames are, the firmware's own answer: no frame
  frame(api) {
    const { s, lab } = this, half = (p) => { const b = api.read(p >>> 0, 2); return b[0] | b[1] << 8; };
    if (!this.live() || this.movie() !== this.now.movie || s.opts.mutant === 'no-wbframe') return 'step';
    const at = api.R[4] >>> 0, sc = s.scene, e = exposureOf(sc), T = this.light.scale, k = this.now.row & 15;
    const [m, n, a] = [T.tables[0].mul, T.tables[0].shift, T.tables[0].pre].map((t) => half(t + 2 * k)), scaled = (v) => ((v >> a) * m) >>> n;
    const row = T.sizes[0] + 10 * k, stride = half(row), rows = half(row + 2), cols = half(row + 4) + 1;
    const L = sensorLight({ scene: sc, t: s.scene_step().t, window: null, light: this.signals() }, cols, rows), data = new Uint8Array(8 * stride * rows), dv = new DataView(data.buffer);
    const full = scaled(FULL), unit = scaled(this.grey) / MID_GREY;
    [L.R, L.G, L.G, L.B].forEach((p, c) => { for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) dv.setUint16(2 * ((c * rows + y) * stride + x), Math.min(full, Math.round(p[y * cols + x] * unit)), true); });
    const sv = Math.round(256 * Math.log2(e.iso / 3.125)), exposure = Math.round(256 * (sc.ev - EV_ZERO - e.ev_offset));
    const block = new Uint8Array(this.block_bytes ?? DATA.bytes), b = new DataView(block.buffer);
    const planes = lab.reserve(data.length);
    api.write(planes, data);
    b.setUint32(DATA.address, planes, true);
    block[DATA.row] = this.now.row;
    b.setInt16(DATA.sv, sv, true); b.setInt16(DATA.exposure, exposure, true); b.setUint32(DATA.movie, this.now.movie ? 1 : 0, true);
    api.write(at, block);
    this.frames += 1;
    return api.done();
  }
  signals() { const { light, s } = this, K = s.scene.light; return { K, ambient: light.signal(K), flash: light.signal(FLASH_K) }; }
  // the light of the live view's frames (scene.mjs renderFrame), null without one
  view() { return this.s.scene?.light && this.gains ? { ...this.signals(), gains: this.gains } : null; }
  // the gains 0x5044f338 gives a frame now: [the mode, its answer, R, B, Gr, Gb]
  gains_now() {
    const { lab } = this, { sim } = lab, set = new Uint8Array(SET_BYTES);
    for (const [o, id] of FRAME_SET) set[o] = this.call(A(GET), { d0: id, a0: 0, d1: 0 }).d0 & 0xFF;
    const out = lab.alloc(new Uint8Array(OUT), 4), mode = this.call(A(MODE)).d0 & 0xFF;
    const rc = this.call(A(GAINS), { d0: mode, a0: out, a1: this.record(this.now.code), d1: lab.alloc(set, 4) }).d0 & 0xFFFF;
    return [mode, rc, ...[0, 2, 4, 6].map((o) => u16(sim, out + o))];
  }
  // the frames' gains asked again; true where they are others
  ask() {
    const { lab } = this, [mode, rc, r, b, g, h] = this.gains_now();
    if (rc !== 0 || !r || !b || g !== h || !g) throw new LiveWbError(`A-LIVEWB-1: the answer ${rc} and the gains ${r} ${b} ${g} ${h} at the white balance mode ${mode}`);
    const was = this.gains;
    this.gains = [r / g, b / g];
    if (was && was[0] === this.gains[0] && was[1] === this.gains[1]) return false;
    this.changed += 1;
    this.runs.push({ at: lab.lab_time(), mode, r: UNITY * r / g, b: UNITY * b / g });
    if (this.runs.length > 256) this.runs.shift();
    return true;
  }
  // A-WBMOV-1: WB_MOV's timers that have run out by now, in their order; true where one did or one was found new. Where
  // SC_TTIMER runs them out: true every POLL_NS, the shorter one's time
  timers() {
    const { lab, s } = this, { sim } = lab, fn = runtime(A(TIMER)), now = lab.lab_time();
    if (this.native_timer()) {
      if (now < this.next_ask) return false;
      this.next_ask = now + POLL_NS;
      return true;
    }
    let acted = false;
    for (let k = 0; ; k++) {
      if (k > 1000) throw new LiveWbError('A-WBMOV-1: more than 1000 timers of WB_MOV due at once');
      const busy = sim.u32(A(BUSY)), up = new Map();
      for (let i = 0; i < ROW_COUNT; i++) {
        const row = A(ROWS) + ROW * i;
        if (busy >>> i & 1 && sim.u32(row + 8) >>> 0 === fn) up.set(sim.u32(row + 12) >>> 0, [row, i, sim.u32(row + 4)]);
      }
      for (const arg of [...this.due.keys()]) if (!up.has(arg)) this.due.delete(arg);
      for (const [arg, [, , ticks]] of up) if (!this.due.has(arg)) { this.due.set(arg, now + ticks * TICK_NS); acted = true; }
      const next = [...this.due].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
      if (!next || next[1] > now) return acted;
      const [arg, at] = next, [row, i, ticks] = up.get(arg);
      sim.word(row + 8, 0);
      sim.word(A(BUSY), (busy & ~(1 << i)) >>> 0);
      const rc = lab.call(CREQ, { d0: CORE, a0: fn, a1: arg }, null, CREQ_FRAME, 200000).d0 | 0;
      if (rc !== 0) throw new LiveWbError(`A-WBMOV-1: CREQ(${CORE}, ${h8(A(TIMER))}) = ${rc}`);
      s.settle('A-WBMOV-1');
      this.due.set(arg, at + ticks * TICK_NS);                                     // (armed again by the function itself)
      this.fired += 1; acted = true;
    }
  }
  // each tick of the application (camapp.mjs tick), in no lab time: true where the gains may have moved. The camera can
  // fall asleep in the same tick (H-SUSPEND): then nothing is asked before it wakes
  tick() {
    const { lab, s } = this;
    if (s.sleeping()) { this.next_ask = 0; return false; }
    if (!this.live()) { this.due.clear(); this.next_ask = 0; return false; }
    const mt = lab.sim.m, held = mt?.machineTime ? mt.timeHold(true) : false;
    try {
      if (this.movie() !== this.now.movie) this.prepare();
      if (this.timers()) { this.prepare(); this.ask(); this.acts += 1; return true; }
    } finally { if (mt?.machineTime) mt.timeHold(held); }
    return false;
  }
  // the scene's light was set or changed
  lit() { if (this.live()) { this.prepare(); this.ask(); } }
}
