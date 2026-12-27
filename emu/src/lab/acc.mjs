// The accelerometer (accOf below; docs/hle-gaps/4.7.md 4.7.3), stood in at its sample cache: what the firmware
// runs natively and what the lab stands in for.
//
// Natively: the ACC module init (H-ACCINIT runs it in the boot's place, its device part stepped over), ACC_MAIN (task
// 121: the probe once, then every 80 ms the cache copy and the correction; on E147 and E148 every 30 ms, cycle_ms),
// PER_SLOPE (task 78: while the GUI has started it, every 20 ms the remap, the conversion to mg, the asin table and the
// stability test, its results for the gauge's getter and its event 0x4125000 to the application) and every reader: the
// GUI's gauge and Level Adjust's sampling loop. Stood in: the sensor's register file at the register API (S-ACCREG: the probe's WHO_AM_I read and its
// two set-up writes), and the sensor with its data-ready pin, the sampler task ACC_SENS_MAIN and its transfer
// (S-ACCSAMPLE: before each of ACC_MAIN's cache copies, one new sample as the read's completion stores it, the packed
// halfwords and the counter + 1). The lab runs neither the data-ready pin (a GIO interrupt) nor PER_SIO's transfer
// layer, which ACC_SENS_MAIN would need; the probe's and the completion's effects are D, the cadence is A-ACC-2.
// On a body with it (accOf) PER_ROTATE runs natively too, by default since 2026-11-23
// (play's --rotate auto; H-ROTINIT: its init in the boot's
// place, which starts task 59): every 100 ms the corrected sample, the remap, mg, the magnitude gate, the orientation
// with its hysteresis and, on a change, event 0x4020310, which the GUI answers by reading the orientation through the
// getter (docs/hle-gaps/4.7.md 4.7.3); the tilt input then turns the camera all the way round. With --rotate off it
// does not run, the orientation stays 0 and the tilt keeps the body's y axis dominant (A-ACC-2).
//
// The sample: a camera at rest reads gravity's reaction, 1 g along the body's up axis. The level camera's sample is the
// firmware's own pose-0 reference (the init computes the six pose references, +-16384 on one axis each, from the axis
// order and polarity that the remap's table also holds, E143's 1, -2, 3; pose 0, "rotate 0", is the level camera, the
// sign PER_ROTATE's orientation 0 wants, D), and a tilt turns it: in the body's axes (the remap's output, in which the level
// camera's 1 g is on y; which way x and z point on the body is not read) the reading is G (-sin roll cos pitch, cos
// roll cos pitch, -sin pitch), G the reference's length (16384, the firmware's 1 g), mapped back to the sensor's axes
// through the inverse of the axis table. So the gauge's getter reads roll back as its horizon (-asin x) and pitch / 3
// as its vertical (-asin z / 3, D); which physical direction is positive is A-ACC-3. The temperature word is 0, 25.0
// degC by the firmware's conversion (raw / 256 + 25, D; A-ACC-1). The gyroscope's words have no reader and are not
// written.
//
// Two other forms of the module (fact 'acc' form; docs/model-survey.md finding 202; their addresses are at the rules in
// src/fw/, since a literal in this directory is an E143 one):
// - 'request' (E145, RequestAccelerometer): the copy asks another module, which keeps the chip's last sample in memory,
//   and is answered at once. That module's reset runs before the init (H-ACCINIT), and S-ACCSAMPLE stores the sample
//   in its words, status 0, before each copy; the request, its route, the answer and the count are the firmware's.
//   There is no register API, so S-ACCREG stays off
// - 'pin' (E129, E132, PinAccelerometer): the module runs natively down to the bus. The chip (S-ACCCHIP,
//   src/lab/tgsensors.mjs) announces a sample every 10 ms on its GIO pin, whose interrupt starts ACC_MAIN, which reads
//   it over IIC and ends; PER_SLOPE, PER_ROTATE and the compass read the module's last one. Neither S-ACCREG nor
//   S-ACCSAMPLE has a part. The readings are in mg, level 0, 1000, 0, the body's axes but for the chip's z, which the
//   task negates (D)
import { FirmwareError, runtime, where } from './hle.mjs';
import { ValueError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { MODEL_INFO, fact } from '../fw/model.mjs';
import { ACC_E143 } from '../fw/facts-const.mjs';

export class AccError extends FirmwareError {}

// This body's accelerometer (src/fw/facts.mjs accelerometer, in the model's disassembly notation, data at run-time
// addresses), or null on a body whose src/fw/models.mjs entry does not run it (acc_native)
export const accOf = () => (MODEL_INFO.acc_native ? fact('acc', ACC_E143) : null);

// A-ACC-2: without PER_ROTATE the tilts the lab takes keep the body's y axis the dominant one, the orientation
// PER_ROTATE (not run) would keep at 0 (it compares the axes' magnitudes, D); a larger tilt would turn the camera's
// orientation, which is then not modelled. With PER_ROTATE (the default where the body has it) any attitude: roll all the way round the lens
// axis, pitch up to the lens pointing straight up or down
export const TILT_MAX_DEG = 45, ROLL_MAX_DEG = 180, PITCH_MAX_DEG = 90;
const s16 = (v) => (v << 16) >> 16;

// The body's reading of a camera turned by roll and pitch (degrees) with 1 g = g, in the remap's output axes
export function bodyReading(roll, pitch, g) {
  const r = (roll * Math.PI) / 180, p = (pitch * Math.PI) / 180;
  return [-Math.sin(r) * Math.cos(p) * g, Math.cos(r) * Math.cos(p) * g, -Math.sin(p) * g];
}
// The remap's inverse: the firmware's remap gives body[i] = sign(axes[i]) * sensor[|axes[i]| - 1] (D), so
// sensor[|axes[i]| - 1] = sign(axes[i]) * body[i]; the halfwords are rounded and must fit a 16-bit sample
export function sensorOf(body, axes) {
  const out = [0, 0, 0], seen = new Set();
  axes.forEach((a, i) => {
    const k = Math.abs(a) - 1;
    if (!(k >= 0 && k < 3) || seen.has(k)) throw new AccError(`the axis table ${JSON.stringify(axes)} is not a permutation with signs`);
    seen.add(k);
    out[k] = Math.round(Math.sign(a) * body[i]);
  });
  for (const v of out) if (v < -32768 || v > 32767) throw new AccError(`sample ${JSON.stringify(out)} does not fit 16 bits`);
  return out;
}
// The field at the compass chip of a camera that points to `heading` (degrees from north through east) with the tilt roll
// and pitch of bodyReading, in the chip's counts X, Y, Z: A-COMPASS-1's field, `north` level and `down`. The chip's axes
// on the three TG bodies (docs/model-survey.md finding 202, D by the signs the firmware's library gets them with): X
// the camera's left, Y its top, Z forward along the lens. bodyReading's axes are the camera's left, top and back in the
// same way, so a positive roll puts the left side down (anticlockwise from behind) and a positive pitch the lens up.
// The bearing the firmware makes of the two is the heading less the roll, D: it is the top edge's turn, not corrected
// for here
export const FIELD = { north: 200, down: 230 };
export function fieldReading(heading, roll, pitch, { north, down } = FIELD) {
  const [h, r, p] = [heading, roll, pitch].map((v) => (v * Math.PI) / 180), { sin, cos } = Math;
  // the unrolled left and top, and forward, each along north and down
  const left = sin(h) * north, top = -sin(p) * cos(h) * north - cos(p) * down;
  return [left * cos(r) - top * sin(r), top * cos(r) + left * sin(r), cos(p) * cos(h) * north - sin(p) * down];
}
export function bodyOf(sensor, axes) { return axes.map((a) => Math.sign(a) * sensor[Math.abs(a) - 1]); }
// A-ACC-2's range check (rotate: PER_ROTATE runs, the whole range): null, or a reason
export function tiltRefusal(roll, pitch, rotate = false) {
  if (!Number.isFinite(roll) || !Number.isFinite(pitch)) return `roll ${roll}, pitch ${pitch}: numbers of degrees`;
  if (rotate) {
    return Math.abs(roll) > ROLL_MAX_DEG || Math.abs(pitch) > PITCH_MAX_DEG ? `roll ${roll}, pitch ${pitch}: roll within ${ROLL_MAX_DEG} and pitch within ${PITCH_MAX_DEG} degrees either way` : null;
  }
  if (Math.abs(roll) > TILT_MAX_DEG || Math.abs(pitch) > TILT_MAX_DEG) return `roll ${roll}, pitch ${pitch}: at most ${TILT_MAX_DEG} degrees either way (A-ACC-2: PER_ROTATE, which would turn the camera's orientation, does not run with --rotate off)`;
  const [x, y, z] = bodyReading(roll, pitch, 1);
  if (y < Math.abs(x) || y < Math.abs(z)) return `roll ${roll}, pitch ${pitch}: the body's y axis would not be the dominant one (A-ACC-2)`;
  return null;
}

export class Accelerometer {
  // lab: the PlayLab; f: accOf's; mutant: the session's mutant (acc-still: no sample is delivered, the
  // counter stays; tilt-ignored: the tilt is not applied; no-rotinit: PER_ROTATE's range without H-ROTINIT, so
  // PER_ROTATE does not run); rotate: PER_ROTATE natively (f.rotate; play's --rotate auto or on)
  constructor(lab, f, mutant = null, rotate = false) {
    if (rotate && !f.rotate) throw new AccError('--rotate on: the body\'s fact acc gives no PER_ROTATE (rotate)');
    this.lab = lab; this.f = f; this.mutant = mutant; this.rotate = rotate;
    this.regs = new Map(f.who_am_i ? [f.who_am_i] : []);       // the register file: WHO_AM_I and what the probe writes
    this.reg_log = [];                                         // [op, register, value or count] of every access
    this.tilt = [0, 0];
    this.level = null; this.axes = null; this.g = null;
    this.sample = null;                                        // the sensor's halfwords [x, y, z]
    this.samples = 0;
  }
  // the stand-ins and assumptions a session with it reports (src/lab/player.mjs), H-ROTINIT apart
  get names() { return ['H-ACCINIT', 'S-ACCREG', 'S-ACCSAMPLE', 'H-SLOPEINIT', 'A-ACC-1', 'A-ACC-2', 'A-ACC-3']; }
  // the sensor's stand-in, before the module's init
  _sensor() {
    const lab = this.lab, f = this.f, { open, read, write, close } = f.reg;
    lab.hook(open, (h, r) => this._open(h, r), 'S-ACCREG open');
    lab.hook(read, (h, r) => this._read(h, r), 'S-ACCREG read');
    lab.hook(write, (h, r) => this._write(h, r), 'S-ACCREG write');
    lab.hook(close, (h, r) => { this.reg_log.push(['close', r.d0 & 0xFF]); h.finish(r, { d0: 0 }); }, 'S-ACCREG close');
    lab.hook(f.device, (h, r) => h.skip_call(r), 'H-ACCINIT device part');
  }
  // H-ACCINIT and H-SLOPEINIT, before the application starts (it starts PER_SLOPE through the GUI's startLevel)
  bring_up() {
    const lab = this.lab, f = this.f, sim = lab.sim;
    this._sensor();
    lab.observe(f.copy, () => this._deliver(), 'S-ACCSAMPLE');
    lab.lt.allow.add(f.main);
    lab.lt.allow.add(f.slope.main);
    lab.call(f.init, null, null, null, 20000);
    const [counterSlot, copySlot] = f.ptrs;
    if (sim.u32(counterSlot) !== f.counter || sim.u32(copySlot) !== runtime(f.copy)) {
      throw new AccError(`H-ACCINIT: the init stored ${h8(sim.u32(counterSlot))} and ${h8(sim.u32(copySlot))}, not the counter ${h8(f.counter)} and the copy ${h8(runtime(f.copy))}`);
    }
    this.main_tid = this._ready(f.main, 'H-ACCINIT', 'ACC_MAIN');
    // the pose-0 reference and the axis table, as the init left them
    const ref = [0, 2, 4].map((o) => s16(sim.u32(f.refs + o) & 0xFFFF));
    this.axes = [0, 4, 8].map((o) => sim.u32(f.axes + o) | 0);
    const body = bodyOf(ref, this.axes);
    this.g = Math.hypot(...ref);
    if (!(body[0] === 0 && body[2] === 0 && body[1] > 0)) {
      throw new AccError(`H-ACCINIT: the pose-0 reference ${JSON.stringify(ref)} is ${JSON.stringify(body)} in the body's axes (axes ${JSON.stringify(this.axes)}), not 1 g up`);
    }
    this.level = ref;
    this.sample = this._compute();
    this._readers();
  }
  // the module's two readers, in the boot's order
  _readers() {
    const lab = this.lab, f = this.f;
    lab.call(f.slope.init, null, null, null, 20000);
    this.slope_tid = this._ready(f.slope.main, 'H-SLOPEINIT', 'PER_SLOPE');
    // H-ROTINIT: PER_ROTATE's init, which the boot calls right after PER_SLOPE's (D): its limits, the orientation 0
    // and the reported index 0, its state set active (it starts itself), task 59 started and named
    if (this.rotate && this.mutant !== 'no-rotinit') {
      lab.lt.allow.add(f.rotate.main);
      lab.call(f.rotate.init, null, null, null, 20000);
      this.rotate_tid = this._ready(f.rotate.main, 'H-ROTINIT', 'PER_ROTATE');
    }
  }
  // the static task with this entry, which its init has just made ready (it runs once the lab task waits)
  _ready(entry, who, name) {
    const nk = this.lab.nk, tids = [...nk.tasks()].filter(([, [e]]) => e === entry).map(([t]) => t);
    if (tids.length !== 1 || (nk.state(tids[0]) & 0xF) !== 2) {
      throw new AccError(`${who}: the init left ${tids.length} task(s) at ${name}'s entry ${h8(entry)}${tids.length === 1 ? ` in state 0x${nk.state(tids[0]).toString(16)}` : ''}, not one ready`);
    }
    return tids[0];
  }
  // After the bring-up's settle: the probe's accesses as the firmware made them (D: open, the WHO_AM_I read, the two
  // set-up writes, close), its success flag set (on E147 also ACC_MAIN's enable, D), and ACC_MAIN in its cycle's
  // wait; a reason, or null
  probe_problem() {
    const f = this.f, want = [['open', ...f.dev], ['read', ...f.who_am_i], ...f.setup.map(([k, v]) => ['write', k, v]), ['close', f.dev[0]]];
    if (JSON.stringify(this.reg_log) !== JSON.stringify(want)) return `S-ACCREG: the probe's accesses ${JSON.stringify(this.reg_log)}, not ${JSON.stringify(want)}`;
    if (!this.lab.nk.timed_waiters().includes(this.main_tid)) return `ACC_MAIN (task ${this.main_tid}) is not in its timed wait after the probe: ${this.lab.nk.state(this.main_tid).toString(16)}`;
    const ok = this.lab.sim.read(f.probed, 2);
    return ok[0] === 1 && ok[1] === 0 ? null : `the probe's success halfword ${h8(f.probed)} reads ${ok[0] | ok[1] << 8}, not 1`;
  }
  // H-ACCINIT's last part, after the probe: the cycles ACC_MAIN has run since the boot on the camera, before the
  // application starts, as one: S-ACCSAMPLE's sample, the cache copy and the correction natively from the lab task (the
  // lab's bring-up starts ACC_MAIN less than one 80 ms cycle before the GUI first reads the gauge, and PER_SLOPE reports
  // the gauge invalid until it has seen a new sample, D)
  prime() {
    const lab = this.lab, r = lab.calls(this.f.copy, null, undefined, undefined, 2000);   // ACC_MAIN calls it by `calls`, D
    if ((r.d0 & 0xFFFF) !== 0) throw new AccError(`H-ACCINIT: the cache copy returned 0x${(r.d0 & 0xFFFF).toString(16)} after the first sample`);
    lab.call(this.f.correct, null, null, null, 20000);
  }
  // the sample for the tilt: the level reference itself at [0, 0] (no rounding), else the turned reading
  _compute() {
    const [roll, pitch] = this.mutant === 'tilt-ignored' ? [0, 0] : this.tilt;
    if (roll === 0 && pitch === 0) return this.level.slice();
    return sensorOf(bodyReading(roll, pitch, this.g), this.axes);
  }
  set(roll, pitch) {
    if (!this.level) throw new AccError('tilt before H-ACCINIT: the accelerometer is not brought up (no level reference)');
    const why = tiltRefusal(roll, pitch, this.rotate);
    if (why) throw new ValueError(`tilt ${why}`);
    this.tilt = [roll, pitch];
    this.sample = this._compute();
  }
  // S-ACCSAMPLE: the completion's stores (D: the halfwords and counter + 1), before ACC_MAIN's copy reads them
  _deliver() {
    if (this.mutant === 'acc-still') return;
    const sim = this.lab.sim, [xyz, temp] = this.f.words, b = new Uint8Array(6), dv = new DataView(b.buffer);
    this.sample.forEach((v, i) => dv.setInt16(2 * i, v, true));
    sim.write(xyz, b);
    sim.write(temp, new Uint8Array(2));
    const n = (sim.u32(this.f.counter) + 1) >>> 0;
    sim.write(this.f.counter, new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24]));
    this.samples += 1;
  }
  // S-ACCREG: the register API's calls answered from the register file: open (d0 channel, d1 device), read (d1
  // register, a0 buffer, a1 count), write (d1 register, a0 value, a1 count), close (d0 channel); each returns 0 (its
  // callers ignore it, D). Only the probe's accesses have the firmware's evidence; any other stops the session
  _open(h, r) {
    const [ch, dev] = this.f.dev;
    if ((r.d0 & 0xFF) !== ch || (r.d1 & 0xFF) !== dev) throw new AccError(`S-ACCREG: open channel ${r.d0 & 0xFF} device ${r.d1 & 0xFF} from ${where(r.mdr)}: only the accelerometer's (${ch}, ${dev}) is modelled`);
    this.reg_log.push(['open', ch, dev]);
    h.finish(r, { d0: 0 });
  }
  _read(h, r) {
    const reg = r.d1 & 0xFF, n = r.a1 >>> 0;
    if (reg !== this.f.who_am_i[0] || n !== 1) throw new AccError(`S-ACCREG: read of ${n} byte(s) at register 0x${reg.toString(16)} from ${where(r.mdr)}: only WHO_AM_I (0x${this.f.who_am_i[0].toString(16)}, one byte) is modelled`);
    this.lab.sim.write(r.a0 >>> 0, new Uint8Array([this.regs.get(reg)]));
    this.reg_log.push(['read', reg, this.regs.get(reg)]);
    h.finish(r, { d0: 0 });
  }
  _write(h, r) {
    const reg = r.d1 & 0xFF, n = r.a1 >>> 0, v = r.a0 & 0xFF;
    if (!this.f.setup.some(([k]) => k === reg) || n !== 1) throw new AccError(`S-ACCREG: write of ${n} byte(s) at register 0x${reg.toString(16)} from ${where(r.mdr)}: only the probe's set-up writes are modelled`);
    this.regs.set(reg, v);
    this.reg_log.push(['write', reg, v]);
    h.finish(r, { d0: 0 });
  }
  // The gauge's getter natively, as the GUI's getSlope calls it (D: its 12-byte record +2 the horizon in 0.1 degree, +4
  // its validity, +6 the vertical, +8 its validity, +10 the body orientation; a caller's +11 = 11 clears both
  // validities, so the record starts zeroed); the lab task's packet area holds it
  gauge() {
    const lab = this.lab, a = lab.nk.packet(new Uint8Array(12));
    lab.call(this.f.slope.get, { a0: a }, null, null, 20000);
    const b = lab.sim.read(a, 12), dv = new DataView(b.buffer, b.byteOffset, 12);
    return { horizon: dv.getInt16(2, true), horizon_ok: dv.getUint16(4, true), vertical: dv.getInt16(6, true), vertical_ok: dv.getUint16(8, true), body: b[10] };
  }
  // PER_ROTATE's results (when it runs): pose, the orientation 0..5 its readers take (D: 0 level, 1 the body's x up,
  // 2 upside down, 3 x down, 4 and 5 z up or down, by the remap's axes, I: z the lens axis); index, the reported 0..4
  // (0 none yet); exif, the getter's code natively (the table at index: 11 none, 1, 6, 3, 8: EXIF's orientation codes,
  // the getter's debug names ROTATE_0, ROTATE_90, ROTATE_180, ROTATE_270, ROTATE_DISABLE for 11, D)
  rotation() {
    const lab = this.lab, r = this.f.rotate;
    const exif = lab.call(r.get, null, null, null, 200).d0 & 0xFFFF;
    return { pose: lab.sim.u32(r.pose) & 0xFFFF, index: lab.sim.u32(r.index), exif };
  }
  // (before bring_up: sample null, as the model holds it, and the registers WHO_AM_I alone)
  status() {
    return { tilt: this.tilt.slice(), sample: this.sample && this.sample.slice(), samples: this.samples, counter: this.lab.sim.u32(this.f.counter), registers: Object.fromEntries([...this.regs].map(([k, v]) => [`0x${k.toString(16)}`, v])),
      ...(this.rotate ? { rotation: this.rotation() } : {}) };
  }
}

// E145's (fact 'acc' form 'request'): the sample goes into the chip module's words, before the copy asks for it
export class RequestAccelerometer extends Accelerometer {
  get names() { return super.names.filter((n) => n !== 'S-ACCREG'); }
  // the chip module's reset, which the boot runs first: no request is answered before it, and none with a sample after
  // it until the chip has given one
  _sensor() {
    const { reset, status, no_data } = this.f, sim = this.lab.sim;
    this.lab.call(reset, null, null, null, 20000);
    const got = sim.u32(status) & 0xFFFF;
    if (got !== no_data) throw new AccError(`H-ACCINIT: the reset ${h8(reset)} left the status ${h8(status)} at 0x${got.toString(16)}, not 0x${no_data.toString(16)}`);
  }
  probe_problem() {
    return this.lab.nk.timed_waiters().includes(this.main_tid) ? null : `ACC_MAIN (task ${this.main_tid}) is not in its cycle's timed wait: ${this.lab.nk.state(this.main_tid).toString(16)}`;
  }
  prime() { if (this.mutant !== 'acc-still') super.prime(); }
  // S-ACCSAMPLE: the three halfwords, the temperature 0, both values valid (enable 3) and the status 0, as the chip
  // module stores a sample it has read (D); the count is the firmware's own, in the request's callback
  _deliver() {
    if (this.mutant === 'acc-still') return;
    const sim = this.lab.sim, { words: [xyz, temp], enable, status } = this.f, b = new Uint8Array(6), dv = new DataView(b.buffer);
    this.sample.forEach((v, i) => dv.setInt16(2 * i, v, true));
    sim.write(xyz, b);
    sim.write(temp, new Uint8Array(2));
    sim.write(enable, Uint8Array.of(3));
    sim.write(status, new Uint8Array(2));
    this.samples += 1;
  }
}

// The TG-5s' (form 'pin'): the chip on the sensors' bus, its line already connected (src/lab/tgsensors.mjs). The
// readings here are the task's: mg along the body's axes; the chip's own z is the other way round
export class PinAccelerometer extends Accelerometer {
  constructor(lab, f, mutant, rotate, chip) {
    super(lab, f, mutant, rotate);
    this.chip = chip;
  }
  get names() { return ['H-ACCINIT', 'H-SLOPEINIT', 'A-ACC-3']; }
  bring_up() {
    const lab = this.lab, f = this.f;
    lab.lt.allow.add(f.main);
    lab.lt.allow.add(f.slope.main);
    this.level = [0, 1000, 0]; this.axes = [1, 2, 3]; this.g = 1000;
    this._show();
    lab.call(f.init, null, null, null, 2000000);
    this._readers();
  }
  // PER_ROTATE registers with the module at its start, which makes the module identify the chip and set it up; without
  // it (--rotate off) the application's readers are the first
  probe_problem() {
    return this.rotate_tid === undefined || this.mutant === 'acc-id' || this.chip.regs.size === 2 ? null : `S-ACCCHIP: set up with ${JSON.stringify(Object.fromEntries(this.chip.regs))} after PER_ROTATE's start`;
  }
  prime() {}
  set(roll, pitch) { super.set(roll, pitch); this._show(); }
  _show() { this.sample = this._compute(); this.chip.sample = [this.sample[0], this.sample[1], -this.sample[2]]; }
  status() {
    return { tilt: this.tilt.slice(), sample: this.sample && this.sample.slice(), samples: this.chip.reads, registers: this.chip.status().regs, ...(this.rotate ? { rotation: this.rotation() } : {}) };
  }
}

export const makeAccelerometer = (lab, f, mutant, rotate, chip = null) => (f.form === 'pin' ? new PinAccelerometer(lab, f, mutant, rotate, chip)
  : new (f.form === 'request' ? RequestAccelerometer : Accelerometer)(lab, f, mutant, rotate));
