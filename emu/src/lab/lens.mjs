// The lens on the mount, natively (models.mjs lens_native: the default on E143, E146, E147, E144, E148 and E118, play.mjs
// lens_option, where env.lens 'stand-in', node's OM_EMU_LENS=stand-in, takes S-LENS instead; on E139, E134, E137, E142, E140
// and E125 where 'native' asks for it, docs/model-survey.md finding 220; docs/hle-gaps/4.4.md 4.4.2, 4.4.3): the firmware's
// lens tasks, its lens driver, its serial driver LENS_SSC and its interrupt run natively against the lens serial
// controller (src/dev/lensssc.mjs) with the lens's microcontroller at the far end (S-LENSMCU, src/lab/lensmcu.mjs). The
// driver's entry points, queue, flags and cache area are the body's, E118's from models.mjs lens_driver, the others' read
// by src/fw/facts.mjs lensDriver (fact lens_driver; E143's addresses below, LENS_DRIVER_E143 there); the deferred-call
// init is fact dpc's, the NAND read operation the card's (fact storage) and LLPSW's bit the body's UI_IN tables' (play.mjs
// CONTROLS). What the lab does in the boot's and the other modules' place:
//   H-DPCINIT   the deferred-call init (pre-kernel, 0x50050279: the rings cleared, IRQs 53..58 attached), run before
//               the lens init, as the boot head runs it before the kernel: the lens's power and detect paths post
//               their continuations as deferred calls (0x5005043f, 0x500503d4), which the triggers' IRQs run at the
//               MN's next idle point (src/dev/dpc.mjs)
//   H-LENSINIT  the boot chain's lens module init (0x502a5d10, boot call 0x50024ab6), then USTART_L's lens data cache
//               load (0x502a6371, boot call 0x5002420e) and lens task variables (0x502a5dff, 0x50024222), in that
//               order (I: the module init clears the cache's ready byte 0x6296d206 that the load sets and the lens
//               start waits on, 0x501263b1, so the load comes after it), and the three lens tasks (LENS_MAIN,
//               LENS_COMMAND, LENS_ASKDATA) started, as the boot's task start would
//   S-LENSNAND  the lens data caches' NAND (0x416e0000, 7 areas of 256 KiB, the area table 0x602a4a24 the flash area
//               driver 0x501a921f reads for area 6) behind the NAND access the card's S-FSNAND serves
//               (src/lab/storage.mjs; S-RESNAND, src/lab/resnand.mjs, layered between them where H-RESINIT runs):
//               erased on a camera that never saved it, the firmware's writes and erases kept for the
//               session (since 2026-12-04: before, only reads were modelled and nothing wrote); the cache load then
//               finds no lens cached (0x50125e24 checks the block's sum, X)
//   H-RAILSTART (a body with fact rail_control: the E144 family's) the task that switches the peripheral rails started, which
//               the lens's power-on asks there for its power, and S-PWRIC behind it (src/lab/rails.mjs); E118 its own
//               such task, with S-PWRSIO behind it (its driver's `power`, src/fw/models.mjs)
//   H-LENSON    TAKE_FUNC's lens request at the camera's start (0x502cd9c7..0x502cd9f2: to LENS_EXEC, word 2 the
//               command 1, word 3 a 12-byte buffer), posted by the lab with no reply queue (word 0 is 0: LENS_MAIN
//               replies only to a queue it is given, 0x502a5ec0, and TAKE_FUNC, which would take the reply, does not run)
//   the mount   a lens on it: the detect pin low (the controller's, src/dev/lensssc.mjs) and the lens lock pin switch
//               LLPSW (UI_IN 0x121c, group 1) released in the idle image, the state of a lens locked on the mount
//               (D: the lens power-on path 0x502c091e powers the lens when 0x5014c015(0x121c) answers 1, which the
//               released bit gives, X)
// The lens's start then runs natively in lab time: LENS_MAIN's camera-on (0x502a6051) arms the lens detect and the
// power-on sequence (0x501240b8: the power pin 125, a 10 ms settle, the wake-up frame, the connection request), the
// init chain (0x50122689 on: the frames of src/lab/lensmcu.mjs) and the state poll. The bring-up runs lab time until
// the driver's lens-0 data-valid and attach flags are set and the chain has reached the state poll, and checks it.
import { fact, MODEL, MODEL_INFO, ON_LAB_MODEL } from '../fw/model.mjs';
import { FACTS } from '../fw/ports.mjs';
import { LENS_DRIVER_E143, DPC_E143, STORAGE_E143 } from '../fw/facts-const.mjs';
import { FirmwareError, where, runtime } from './hle.mjs';
import { OLYQEWR } from './display.mjs';
import * as K from './kernel.mjs';
import * as N from './nav.mjs';
import { LensMcu, frameName } from './lensmcu.mjs';
import { touchScene } from './scene.mjs';
import { startRails, startPower } from './rails.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { pack32 } from '../util/bytes.mjs';

class NativeLensError extends FirmwareError {}

// the lab time the bring-up gives the lens's start, at most, and the step it runs it in
const LENS_START_MS = 1000, LENS_STEP_MS = 10;
// H-LENSON's command, TAKE_FUNC's camera-on: word 2 of its request to LENS_EXEC, `mov 1,d0; mov d0,(24,sp)` before
// the post (0x502cd9c7..0x502cd9f2, D; E146's and E147's TAKE_FUNC the same, D)
const LENS_CAMERA_ON = 1;
// The E144 family's flash access reads with 0x100, 0x101 and 0x102 alike (one compare for each before the one read call,
// D: docs/hle-gaps/4.4.md 4.4.21); the lens cache's load asks 0x101 there, the file system 0x102, fact storage's read
const READS_E144 = [0x100, 0x101, 0x102];
// and E125's with 0x101 and 0x103 (0x500acf9c and 0x500acfa2, one call 0x50038edd for both, whose second argument goes to
// the part's driver, D; the same code on every body whose file system reads with 0x103, X, a scan); its lens cache's load
// asks 0x101 (X)
const READS_E125 = [0x101, 0x103];
export const nandReads = (read) => [READS_E144, READS_E125].find((ops) => ops.includes(read)) ?? [read];
const AREA_WRITE = 0x10108;            // the flash area driver's write (S-LENSNAND below)

// The idle image's LLPSW released, its bit at the other level than the entry's polarity (E143's bit 0 reads as
// EV_PRESS_LLPSW): a lens locked on the mount (before UI_IN's groups are pushed)
export function lockLens(images, llpsw) {
  if (!llpsw) throw new NativeLensError('the mount: LLPSW (0x121c) is not in the body\'s UI_IN tables');
  const [g, b, bit, , , pol] = llpsw;
  if (pol) images[g][b] &= ~(1 << bit) & 0xFF; else images[g][b] |= 1 << bit;
}

export class NativeLens {
  // session: the PlaySession; llpsw: LLPSW's entry of the body's UI_IN tables [group, byte, bit, code, type, polarity]
  // (play.mjs CONTROLS)
  constructor(session, llpsw) {
    this.s = session;
    this.f = MODEL_INFO.lens_driver ?? fact('lens_driver', LENS_DRIVER_E143);
    this.rails = ON_LAB_MODEL ? null : FACTS[MODEL]?.rail_control ?? null;   // (the E143 family's lens has a power pin)
    this.dpc_init = fact('dpc', DPC_E143).init;
    ({ read: this.nand_read, write: this.nand_write } = fact('storage', STORAGE_E143).nand);
    this.nand_reads = this.f.cache_read ? [this.nand_read, this.f.cache_read] : nandReads(this.nand_read);
    this.nand_erase = MODEL_INFO.res_nand?.erase ?? null;   // the flash area driver's erase (S-RESNAND's too)
    this.llpsw = llpsw;
    this.mcu = new LensMcu(session.lens_model, { margin: MODEL_INFO.lens_driver?.focus_margin });
    this.mcu.stuck = session.opts.mutant === 'lens-stuck';
    this.mcu.zeros = session.opts.mutant === 'lens-noopt';
    this.given = null;                   // the scene's focus distance the focus group was last put to
    this.ssc = null;
    this.area = null;                    // S-LENSNAND: the caches' area once the firmware writes or erases it
    this.nand_writes = 0; this.nand_erases = 0;
    this.log = [];                       // [kind, detail] of every stand-in action
    this.started = false;
  }
  lock(images) { lockLens(images, this.llpsw); }
  // after_init: a start the boot makes right after the lens module init (BC's, src/lab/ismcu.mjs)
  bring_up(after_init = null) {
    const s = this.s, lab = s.lab, f = this.f, devs = lab.sim.m.devices;
    if (!devs.lens || !devs.dpc) throw new NativeLensError('H-LENSINIT: the board gives no lens controller or deferred-call triggers (src/fw/board.mjs lens, dpc)');
    this.ssc = devs.lens;
    this.ssc.connect({ frame: (fr) => this.frame(fr) });
    this.ssc.mount(true);
    if (!s.storage) throw new NativeLensError('S-LENSNAND: the lens data cache needs the NAND access the card\'s file system serves (src/lab/storage.mjs S-FSNAND)');
    const access = s.storage.f.nand.access;
    // (named after the layers below: S-FSNAND, and S-RESNAND where H-RESINIT runs)
    // (with S-NANDCTL, nandctl.mjs, the access runs itself)
    if (!s.nand_ctl) lab.wrap(access, (prev) => (h, r) => this._nand(h, r, prev), `${lab.hooks.get(runtime(access))?.[1] ?? 'S-FSNAND'}, S-LENSNAND`);
    // (where H-ADINIT runs, the play bring-up ran H-DPCINIT before it: src/lab/play.mjs)
    if (!s.dpc_init) lab.step('H-DPCINIT the deferred-call init 0x50050279 (pre-kernel)', () => lab.call(this.dpc_init, null, null, null, 200000));
    if (this.rails) s.rails = startRails(s, this.rails, (e, label) => this.start_task(e, label));
    if (f.power) s.power_chip = startPower(s, f.power, (e, label) => this.start_task(e, label));
    lab.step('H-LENSINIT the lens module init 0x502a5d10 (boot call 0x50024ab6)', () => lab.call(f.module_init, null, null, null, 2000000));
    after_init?.();
    lab.step('H-LENSINIT the lens data cache load 0x502a6371 (USTART_L)', () => lab.call(f.cache_init, null, null, null, 2000000));
    if (f.task_vars) lab.step('H-LENSINIT the lens task variables 0x502a5dff (USTART_L)', () => lab.call(f.task_vars, null, null, null, 200000));
    this.tids = [];
    for (const e of f.tasks) this.tids.push(this.start_task(e, 'H-LENSINIT'));
    s.settle('H-LENSINIT lens tasks');
    // H-LENSON
    const q = lab.sim.read(f.exec_queue, 2), queue = q[0] | q[1] << 8;
    const buf = lab.alloc(new Uint8Array(12), 4);
    const payload = lab.alloc(pack32(0, 1, LENS_CAMERA_ON, buf), 4), desc = lab.alloc(pack32(payload, 16), 4);
    const r = lab.call(OLYQEWR, { d0: queue, d1: 0xFFFFFFFF, a0: desc }, null, null, 2000000);
    if (r.d0 !== 0) throw new NativeLensError(`H-LENSON: the request to LENS_EXEC (queue ${queue}) = ${h8(r.d0)}`);
    this.log.push(['lens-on', `queue ${queue}, command ${LENS_CAMERA_ON}`]);
    s.settle('H-LENSON');
    const t0 = lab.lab_time();
    while (!this.ready() && lab.lab_time() - t0 < LENS_START_MS * 1e6) this.run(LENS_STEP_MS);
    if (!this.ready()) throw new NativeLensError(`the lens's start: after ${LENS_START_MS} ms flags ${JSON.stringify(this.flags())}, frames ${JSON.stringify(this.mcu.frames.slice(-12))}`);
    this.started = true;
    this.log.push(['lens-start', `${(lab.lab_time() - t0) / 1e6} ms, ${this.mcu.frames_n} frames`]);
  }
  // the static task with this entry started, as the boot's task start would: its id
  start_task(e, label) {
    const { nk, lt } = this.s.lab, t = [...nk.tasks()].filter(([, [en]]) => en === e).map(([id]) => id);
    if (t.length !== 1 || nk.state(t[0]) !== 0x10) throw new NativeLensError(`${label}: static tasks with entry ${h8(e)}: ${JSON.stringify(t)}, not one dormant`);
    lt.allow.add(e);
    const [rc] = nk.svc('act_tsk', { d0: t[0] });
    if (rc !== K.E_OK) throw new NativeLensError(`${label}: act_tsk(${t[0]}) = ${rc}`);
    return t[0];
  }
  // lab time, ms of it, inside the bring-up's step (as a wait's slices run it, src/lab/nav.mjs wait_until)
  run(ms) {
    const lab = this.s.lab;
    lab.step_storm += Math.ceil(ms * N.WAIT_STORM_PER_MS);
    lab.lt.elapse_until(lab.lab_time() + ms * 1e6, () => lab.lab_time(), (x) => lab.run_to_event(x), N.STEP_HOOKS * 4 + ms * N.WAIT_HOOKS_PER_MS);
  }
  flags() {
    const sim = this.s.lab.sim, { valid, attach, ready } = this.f.flags;
    return { valid: sim.read(valid, 1)[0], attach: sim.read(attach, 1)[0], ready: sim.read(ready, 1)[0] };
  }
  // the driver's lens 0 attached with its data valid, and the chain at its state poll
  ready() {
    const fl = this.flags();
    return fl.valid === 1 && fl.attach === 1 && this.mcu.counts.has('c1 80');
  }
  // the controller's far end: S-LENSMCU (an unknown frame throws a LensError, which the controller reports on its
  // line and turns into a bus error: the session stops there, naming the frame)
  // a frame that moves the focus group moves the scene's focus with it: the picture is rendered where the lens stands
  // (and the live view's blur follows its aperture: play.mjs aperture_follow)
  frame(fr) {
    const from = this.mcu.position, av = this.mcu.stopped, reply = this.mcu.frame(fr), to = this.mcu.position;
    if (this.mcu.stopped !== av) this.log.push(['aperture', `${this.mcu.stopped === null ? 'open' : `F${this.mcu.fnumber().toFixed(1)}`} by ${frameName(fr)}`]);
    if (to !== from) {
      const sc = this.s.scene, m = this.mcu.focus_m();
      this.log.push(['focus', `position ${from} -> ${to} (${+m.toFixed(3)} m) by ${frameName(fr)}`]);
      if (sc) { sc.lens.focus_m = this.given = m; touchScene(sc); }
    }
    return reply;
  }
  // S-LENSNAND (and S-FSNAND below it): the lens caches' area erased, the firmware's writes kept
  _nand(h, r, prev) {
    const [base, size] = this.f.cache_area, flash = r.a1 >>> 0, n = r.d0 >>> 0, op = r.d1 >>> 0;
    const lab = this.s.lab;
    // a read of no bytes reads nothing: without H-RESINIT (a host without env.nand, a body without MODELS res_nand) the resource loader 0x501a8ca0 does not run and its tables stay 0, so the lens data
    // lookup 0x502ae5d9, whose types 0x8002..0x8005 res_read serves at 0x501a9633 (the sub-tables (0xa32db1f4 + 4k)), reads 0
    // bytes at 0 and logs the lens as not found (X); with H-RESINIT it reads the lens's record from the large-data
    // block (src/lab/resnand.mjs, X: 13824 bytes at 0x4709de00 for S-LENSMCU's lens, on E146 and E147 too)
    if (n === 0 && this.nand_reads.includes(op)) { this.log.push(['nand', `read 0 bytes at ${h8(flash)} from ${where(r.mdr)}`]); return h.finish(r, { d0: 0 }); }
    if (flash < base || flash + n > base + size) return prev(h, r);
    const off = flash - base;
    // the writes and erases kept for the session (2026-12-04, docs/hle-gaps/4.1.md 4.1.32; D unless tagged): the flash
    // area driver's area write (E143 0x501a9988, the area table 0x602a4a24 + 16 x the index) erases the area (op
    // 0x10300, 0x501a99a1..0x501a99a7) and writes the buffer to its start (op 0x10108, 0x501a99ce..0x501a99d4; what
    // its bit 3 selects beside S-FSNAND's write 0x10100 is not read); LENS_MAIN's camera-off, which TAKE_FUNC_CP's stop
    // asks on the native TAKE route (LENS_EXEC command 2, 0x503a0cbf), saves the cache through it (X)
    const write = op === this.nand_write || op === AREA_WRITE;
    if (write || (this.nand_erase !== null && op === this.nand_erase)) {
      this.area ??= new Uint8Array(size).fill(0xFF);
      if (write) { this.area.set(lab.sim.read(r.a0 >>> 0, n), off); this.nand_writes += 1; } else { this.area.fill(0xFF, off, off + n); this.nand_erases += 1; }
      const task = this.task_name();
      this.log.push(['nand', `${write ? 'write' : 'erase'} ${n} bytes at ${h8(flash)} from ${where(r.mdr)}${task ? ` (${task})` : ''}`]);
      return h.finish(r, { d0: 0 });
    }
    if (!this.nand_reads.includes(op)) throw new NativeLensError(`S-LENSNAND: NAND access 0x${op.toString(16)} of ${n} bytes at flash ${h8(flash)} from ${where(r.mdr)}: reads, writes and erases are modelled`);
    lab.sim.write(r.a0 >>> 0, this.area ? this.area.subarray(off, off + n) : new Uint8Array(n).fill(0xFF));
    this.log.push(['nand', `read ${n} bytes at ${h8(flash)}`]);
    h.finish(r, { d0: 0 });
  }
  // the lens task running (by its entry), else null
  task_name() {
    const lab = this.s.lab, cur = lab.lt.current();
    const t = (this.tids ?? []).find((id) => lab.nk.tcb(id) === cur);
    return t === undefined ? null : `task ${t} ${h8(lab.nk.entry(t))}`;
  }
  // the zoom ring to the step nearest focal_mm (S-SCENE's focal length), true where it moved: the lens reports it at the
  // driver's next state poll (X: every 100 ms)
  zoom(focal_mm) {
    const moved = this.mcu.setFocal(focal_mm);
    if (moved) this.log.push(['zoom', `${this.mcu.focal()} mm`]);
    return moved;
  }
  // the focus group to the scene's focus distance (S1's focus, or the scene's own setting), as an AF the lab does not
  // run would leave it: the lens reports the position at the next state poll
  focus(focus_m) {
    if (focus_m === this.given) return;
    this.given = focus_m;
    if (this.mcu.setFocus(focus_m)) this.log.push(['focus', `position ${this.mcu.position} (${+focus_m.toFixed(3)} m)`]);
  }
  status() { return { started: this.started, flags: this.flags(), frames: this.mcu.frames_n, counts: Object.fromEntries(this.mcu.counts), zoom: this.mcu.focal() }; }
  take_log() { return this.log.splice(0); }
}
