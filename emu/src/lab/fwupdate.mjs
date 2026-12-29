// The camera's own firmware update from a file on the card, up to its OK or NG (docs/hle-gaps/4.7.md 4.7.75; E143, E146
// and E147 under control camapp 3). The user chooses the update on the Firmware Version page; the application shows two
// pictures in turn, saves the settings, reads the file and hands it to the task FIRMUP_SRV, which checks every block of
// it before it writes the first, shows "OK" or "NG" and waits for the power lever. All of that is the firmware's own
// code here. Nothing is ever written: the lab has no flash, sub-CPU or IS controller that takes a new firmware, and
// records each write in its place. A damaged file, or another body's, is refused by the firmware's own check, which
// runs as it is; the lab neither helps a file past it nor makes one.
//
// The code's addresses are src/fw/facts-update.mjs's (one rule, read from the body's image), which has E143's in its
// comments.
//
//   H-FWUPSTART    the boot starts FIRMUP_SRV in USTART5 and the lab ends there: its init is run once the camera has
//                  looked at a file in the card's update folder (which the Firmware Version page does), so that every
//                  other session is as it was, and its static task is started HOLD_MS after the two pictures began:
//                  the check takes no more than 4 s of lab time and lets no step end within it, so the pictures
//                  would never be seen in turn
//   H-EFFECTSTART  the same for EFFECT and EFFECT_EXE, whose alternation the update asks for: EFFECT's queue is theirs
//                  from the update's request on, and S-MODACK's before it, as in every other session
//   H-FWUPWAIT     the final wait looks at the lever in a loop that never sleeps, on a CPU that has nothing else to
//                  do; the lab's lever moves between two runs of lab time, so the task sleeps WAIT_MS before each look
//   S-FWUPDATE     the writes: each block's flash write, and the IS controller's two parts, recorded as {part, to,
//                  bytes} and answered good, with nothing changed. The boot part, the date's file, the lens and the
//                  strobe stop the session by name
//   S-SCPUBOOT     the sub-CPU in its ROM boot loader at SIO channel 2: it answers the connection and the read of the
//                  firmware's date with the date of the image it is offered, so the camera finds the update
//                  unnecessary, as with the release it has; an erase or a write stops the session
import { MODEL, fact } from '../fw/model.mjs';
import { STORAGE_E143 } from '../fw/facts-const.mjs';
import { firmwareUpdate, updateSearch } from '../fw/facts-update.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { FirmwareError, disasm, runtime, where } from './hle.mjs';
import * as K from './kernel.mjs';
import { K_CFLUSH, FLASH_SAVE } from './menu.mjs';
import { OLYTASS, DEVICE } from './display.mjs';
import { POWER_OFF } from './power.mjs';
import { SIO_CLOSE, SIO_CONFIG, SIO_OPEN, SIO_TRANSFER } from './scpulink.mjs';
import { cat, pack } from '../util/bytes.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

// the bodies whose server has the form of src/fw/facts-update.mjs
export const FWUPDATE_BODIES = ['E143', 'E146', 'E147'];
export class FwUpdateError extends FirmwareError {}

export const WAIT_MS = 50;                       // H-FWUPWAIT
export const HOLD_MS = 2500;                     // H-FWUPSTART: past the pictures' second change (X)
export const CHECK_INSNS = 2000000000;           // a whole file's check: 1.49e9 instructions on E143 in one run (X)
const OP_PROGRAM = 0x10101, OP_STORE = 0x10100;  // the flash access's operations that change it
// EFFECT's command 0: its record's byte 14 is the kind, 10 the update's alternation (D)
const EFFECT_SET = 0, EFFECT_KIND = 14, EFFECT_UPDATE = 10;
const IS_PARTS = { 1: 'BURE', 2: 'LUKE' };

// S-SCPUBOOT: the STM32's SPI boot loader as far as the updater's "unnecessary" path asks it. feed(bytes) takes one
// full duplex transfer and gives the bytes sent back. date(address, n): the bytes the flash holds there, or null
export class ScpuBoot {
  constructor(date, { nack = false } = {}) {
    this.date = date; this.nack = nack;
    this.state = 'sync'; this.cmd = null; this.address = null; this.count = null;
    this.reads = []; this.log = [];
  }
  fail(what) { throw new FwUpdateError(`S-SCPUBOOT: ${what}: the lab's sub-CPU takes no new firmware`); }
  // the acknowledge: a byte of 0, then the answer (0x79, or the NACK 0x1f), which the host echoes when it is good
  ack(next) { this.state = 'ack'; this.next = next; }
  feed(b) {
    const out = new Uint8Array(b.length), sum = (a) => a.reduce((x, y) => x ^ y, 0);
    switch (this.state) {
      case 'sync':
        if (b.length !== 1 || b[0] !== 0x5A) this.fail(`${b.length} bytes, first 0x${b[0].toString(16)}, before the connection`);
        out[0] = 0xA5; this.ack('command'); return out;
      case 'ack':
        if (b.length !== 1) this.fail(`${b.length} bytes where an acknowledge is asked for`);
        if (b[0] === 0x79) { this.state = this.next; return out; }
        out[0] = this.nack && this.next === 'command' ? 0x1F : 0x79; return out;
      case 'command':
        if (b.length !== 3 || b[0] !== 0x5A || (b[1] ^ 0xFF) !== b[2]) this.fail(`a command of ${b.length} bytes`);
        this.cmd = b[1]; this.log.push(this.cmd);
        if (this.cmd === 0x44) this.fail('the erase of its whole flash (command 0x44)');
        if (this.cmd !== 0x11) this.fail(`command 0x${this.cmd.toString(16)}`);
        this.ack('address'); return out;
      case 'address':
        if (b.length !== 5 || sum(b.subarray(0, 4)) !== b[4]) this.fail(`an address of ${b.length} bytes`);
        this.address = (b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]) >>> 0;
        this.ack('count'); return out;
      case 'count':
        if (b.length !== 2 || (b[0] ^ 0xFF) !== b[1]) this.fail(`a count of ${b.length} bytes`);
        this.count = b[0] + 1; this.ack('dummy'); return out;
      case 'dummy':
        if (b.length !== 1) this.fail(`${b.length} bytes where a read's first is due`);
        this.state = 'data'; return out;
      default: {
        const d = b.length === this.count ? this.date(this.address, this.count) : null;
        if (!d) this.fail(`a read of ${b.length} bytes at ${h8(this.address)}`);
        this.reads.push([this.address, this.count]);
        out.set(d); this.state = 'command'; return out;
      }
    }
  }
}

export class FirmwareUpdate {
  // the session's, or null on a body without this form of the server, or where the application's requests do not reach
  // their components (control camapp 1 and 2)
  static of(session) {
    if (!FWUPDATE_BODIES.includes(MODEL) || !session.camapp?.native_tra) return null;
    try { return new FirmwareUpdate(session); } catch (e) {
      if (!session.lab.patch) throw e;               // (a patched server may have another form: its task stays down)
      return null;
    }
  }
  constructor(session) {
    this.s = session; this.lab = session.lab;
    this.access = fact('storage', STORAGE_E143).nand.access;
    this.found = ruleOf(this.lab.image, 'updateSearch', () => updateSearch(this.lab.image));
    if (!this.found) throw new FwUpdateError(`H-FWUPSTART: ${MODEL}'s image logs no start of FIRMUP_SRV`);
    this.f = null;                     // the whole rule's answer, asked for by start(): most sessions never need it
    this.wanted = false;               // a file in the update folder was looked at
    this.started = false;              // start() has begun to run the tasks' inits (H-FWUPSTART, H-EFFECTSTART)
    this.down = false;                 // a patched image's server has another form: the tasks stay down
    this.tid = null;                   // FIRMUP_SRV's task
    this.effect_on = false;            // the update asked EFFECT for its alternation, at effect_at
    this.effect_at = 0;
    this.serving = false;              // FIRMUP_SRV's task runs
    this.requests = [];                // each request FIRMUP_SRV took: {type, bytes}
    this.writes = [];                  // S-FWUPDATE's record: {part, to, bytes}
    this.verdict = null;               // 'OK' or 'NG', once the camera shows it
    this.log_saves = 0;                // the RAM log's saves by the server (S-PWRLOG)
    this.codes = [];                   // the validator's answers
    this.first_look = null;            // the lever at the final wait's first look: 'on' or 'off'
    this.pictures = 0; this.planes = null;   // the display's changes during the update (player.mjs marks)
    this.boot = null; this.boot_options = {}; this.boot_image = null; this.boot_config = null;
    this.lab.observe(this.found, () => { this.wanted = true; }, 'obs-fwup-found');
  }
  get running() { return this.effect_on || this.requests.length > 0; }
  // between two runs of the firmware (camapp.mjs tick)
  tick() {
    if (this.wanted && !this.down && this.tid === null) this.start();
    if (this.effect_on && !this.serving && this.lab.lab_time() - this.effect_at >= HOLD_MS * 1e6) this.serve();
    if (this.running) this.look();
  }
  start() {
    const { lab } = this;
    let f;
    try {
      f = this.f = ruleOf(lab.image, `firmwareUpdate ${K_CFLUSH} ${this.access} ${FLASH_SAVE}`, () => firmwareUpdate(lab.image, { flush: K_CFLUSH, access: this.access, save: FLASH_SAVE }));
    } catch (e) {
      if (!lab.patch) throw e;                       // (as in of())
      this.down = true; return;
    }
    this.layers();
    this.started = true;
    // the boot's order: EFFECT_EXE and EFFECT in stage 4, FIRMUP_SRV in stage 5
    const exec = this.prepare(f.exec, 'H-EFFECTSTART (EFFECT_EXE)');
    this.run(exec, 'H-EFFECTSTART (EFFECT_EXE)');
    this.run(this.prepare(f.effect, 'H-EFFECTSTART (EFFECT)'), 'H-EFFECTSTART (EFFECT)');
    const q = lab.sim.read(f.effect.queue, 2);
    this.effect_queue = q[0] | q[1] << 8;
    this.tid = this.prepare(f.server, 'H-FWUPSTART');
  }
  // a static task's init, and its id
  prepare(t, name) {
    const { lab } = this, b = lab.sim.read(t.word, 2), tid = b[0] | b[1] << 8, entry = tid ? lab.nk.entry(tid) : null;
    if (!entry || lab.nk.state(tid) !== 0x10) throw new FwUpdateError(`${name}: the id word ${where(t.word)} holds ${tid}, not a dormant static task`);
    lab.call(t.init, null, null, null, 200000);
    lab.lt.allow.add(entry);
    return tid;
  }
  run(tid, name) {
    const [rc] = this.lab.nk.svc('act_tsk', { d0: tid });
    if (rc !== K.E_OK) throw new FwUpdateError(`${name}: act_tsk(${tid}) = ${rc}`);
    this.s.settle(name);
    if (this.lab.nk.state(tid) !== 4) throw new FwUpdateError(`${name}: task ${tid} is in state ${this.lab.nk.state(tid)} after its start, not waiting`);
  }
  // the server's task: the request has waited in its queue since the application's post
  serve() {
    this.serving = true;
    const [rc] = this.lab.nk.svc('act_tsk', { d0: this.tid });
    if (rc !== K.E_OK) throw new FwUpdateError(`H-FWUPSTART: act_tsk(${this.tid}) = ${rc}`);
  }
  // EFFECT's queue is its task's own from the update's request on (camapp.mjs _sync_send)
  owns(q, r) {
    if (q !== this.effect_queue) return false;
    if (!this.effect_on && r.d1 >>> 0 === EFFECT_SET && this.lab.sim.read((r.a0 >>> 0) + EFFECT_KIND, 1)[0] === EFFECT_UPDATE) { this.effect_on = true; this.effect_at = this.lab.lab_time(); }
    return this.effect_on;
  }
  // the server's task runs now
  in_server() { const lt = this.lab.lt; return this.tid !== null && lt.current() === lt.tcb(this.tid) && !K.non_task_context(this.lab); }
  layers() {
    const { lab, f } = this, sim = lab.sim;
    const over = (at, make, name) => { if (lab.hooks.has(runtime(at))) lab.wrap(at, make, name); else lab.hook(at, make((h, r) => lab.passthrough(r)), name); };
    (lab.cflush_listed ??= new Set()).add(f.flush);
    (lab.flash_save_listed ??= new Set()).add(f.save);          // with --nvram off: S-FLASHSAVE answers the save
    lab.observe(f.asked, (l, r) => {
      const q = sim.read(r.sp + f.request, 32), dv = new DataView(q.buffer, q.byteOffset, 32);
      this.requests.push({ type: dv.getUint16(16, true), bytes: dv.getUint32(4, true) });
      this.limit ??= sim.m.insnLimit();
      sim.m.setInsnLimit(Math.max(this.limit, CHECK_INSNS));
    }, 'obs-fwup-request');
    for (const at of f.verdict) lab.observe(at, (l, r) => this.codes.push(r.d0 & 0xFFFF), 'obs-fwup-verdict');
    lab.observe(f.ok, () => { this.verdict = 'OK'; }, 'obs-fwup-ok');
    // the NG end with a mode other than 4 is a light without a picture (a sub-CPU or LUKE error)
    lab.observe(f.ng, (l, r) => { this.verdict = (r.d0 & 0xFF) === 4 ? 'NG' : 'stopped'; }, 'obs-fwup-ng');
    lab.observe(f.wait, () => { this.pictures++; if (this.limit) sim.m.setInsnLimit(this.limit); }, 'obs-fwup-wait');
    // H-FWUPWAIT: `mov WAIT_MS,d0; call OlyTaSS; mov d3,d0; jmp` back behind the loop's own `mov d3,d0`, in a block of
    // its own, since the task sleeps in it
    const wait = lab.alloc(new Uint8Array(16), 4), [mask, size] = lab.frame(OLYTASS);
    sim.write(wait, cat(Uint8Array.of(0x80, WAIT_MS, 0xDD), pack('<I', (runtime(OLYTASS) - wait - 2) >>> 0), Uint8Array.of(mask, size, 0x8C, 0xDC), pack('<I', (runtime(f.loop) + 1 - wait - 10) >>> 0)));
    lab.hook(f.loop, (h, r) => {
      this.first_look ??= this.s.lever_off() ? 'off' : 'on';
      sim.set_registers({ ...r, pc: wait, fault: 0 });
    }, 'H-FWUPWAIT');
    // the update's own supply cut: H-POWER follows it to its last write, where the session ends (power.mjs)
    lab.observe(disasm(this.callee(f.cut)), (l, r) => { if (disasm(r.mdr) === f.cut) this.s.update_cut(r); }, 'obs-fwup-cut');
    // S-FWUPDATE
    over(this.access, (prev) => (h, r) => {
      const op = r.d1 >>> 0;
      if (op !== OP_PROGRAM && !(op === OP_STORE && this.in_server())) return prev(h, r);
      // S-PWRLOG's write, as at a power-off (power.mjs): the server of E146 and E147 saves the RAM log before the check
      const log = POWER_OFF?.log;
      if (log && op === OP_STORE && disasm(r.mdr) === log.ret && r.a1 >>> 0 === log.nand[0] && r.d0 >>> 0 === log.nand[1]) { this.log_saves++; h.finish(r, { d0: 0 }); return; }
      const at = disasm(r.mdr), what = `${r.d0 >>> 0} bytes at ${h8(r.a1)} from ${where(r.mdr)}`;
      if (at === f.writes.part) return this.taken(h, r, this.part_at(r.a0 >>> 0), r.a1 >>> 0, r.d0 >>> 0);
      throw new FwUpdateError(`S-FWUPDATE: ${at === f.writes.boot ? 'the boot part' : at === f.writes.date ? 'the date\'s file' : `a flash write (operation 0x${op.toString(16)}) the lab knows no place for`}, ${what}: refused, nothing is written`);
    }, 'S-FWUPDATE (flash)');
    lab.hook(f.is, (h, r) => this.taken(h, r, `${this.part_at(r.a0 >>> 0)} ${IS_PARTS[r.d1 & 0xFF] ?? `part ${r.d1 & 0xFF}`}`, null, r.d0 >>> 0), 'S-FWUPDATE (IS controller)');
    for (const [at, what] of [[f.lens, 'lens'], [f.strobe, 'flash unit']]) lab.hook(at, (h, r) => { throw new FwUpdateError(`S-FWUPDATE: the update of the ${what} from ${where(r.mdr)}: its side of the transfer is not modelled, nothing is sent`); }, `S-FWUPDATE (${what})`);
    // S-SCPUBOOT: PER_SIO's channel, opened by the server's task where PER_SCPU's is closed
    lab.observe(f.scpu, (l, r) => { this.boot_image = null; this.scpu_part = this.part_at(r.a0 >>> 0); }, 'obs-fwup-scpu');
    lab.observe(f.scpu_try, (l, r) => { const p = r.a0 >>> 0; this.boot_image = { at: sim.u32(p), to: sim.u32(p + 4), bytes: sim.u32(p + 8) }; }, 'obs-fwup-scpu-try');
    const mine = (at, fn, name) => over(at, (prev) => (h, r) => (this.in_server() ? fn(h, r) : prev(h, r)), name);
    mine(SIO_OPEN, (h, r) => {
      if (!lab.scpu_link || !this.boot_image) throw new FwUpdateError(`S-SCPUBOOT: SIO channel ${r.d0 & 0xFF} opened from ${where(r.mdr)} outside an attempt at the sub-CPU`);
      const { at, bytes } = this.boot_image, date = sim.u32(at + bytes + 24), top = 0x0803FFF8;
      this.boot = new ScpuBoot((a, n) => (a === top && n === 4 ? Uint8Array.of(date >>> 24, date >>> 16, date >>> 8, date) : null), this.boot_options);
      this.boot_config = null;
      if (r.a0) h.finish_after(r, disasm(r.a0), { a0: r.a1 }); else h.finish(r, { d0: 0 });
    }, 'S-SCPUBOOT open');
    mine(SIO_CONFIG, (h, r) => { this.boot_config = sim.read(r.a0 >>> 0, 16).slice(); h.finish(r, { d0: 0 }); }, 'S-SCPUBOOT configure');
    mine(SIO_TRANSFER, (h, r) => {
      const d = sim.read(r.a0 >>> 0, 28), dv = new DataView(d.buffer, d.byteOffset, 28), [ch, dirs, tx, rx] = d, w = (o) => dv.getUint32(o, true);
      if (!this.boot || !this.boot_config || ch !== this.boot_config[0] || dirs !== 3 || tx !== rx || !tx || !w(4) || !w(8)) throw new FwUpdateError(`S-SCPUBOOT: a transfer of ${tx} and ${rx} bytes on channel ${ch} from ${where(r.mdr)}`);
      sim.write(w(8), this.boot.feed(sim.read(w(4), tx).slice()));
      lab.scpu_link.ends.push({ rx: w(20), tx: w(12), desc: r.a0 >>> 0, arg: w(16) });   // delivered as S-SIO2's
      h.finish(r, { d0: 0 });
    }, 'S-SCPUBOOT transfer');
    mine(SIO_CLOSE, (h, r) => { this.boot_config = null; h.finish(r, { d0: 0 }); }, 'S-SCPUBOOT close');
  }
  // the callee (run-time) of the call that returns to ret
  callee(ret) { const at = runtime(ret) - 7, b = this.lab.sim.read(at, 5); return (at + (b[1] | b[2] << 8 | b[3] << 16 | b[4] << 24)) >>> 0; }
  // a block's name, as its file's head has it: the letter and the two halves of its kind ("E 0101")
  part_at(a) { const b = this.lab.sim.read(a, 32); return `${String.fromCharCode(b[1])} ${(b[20] | b[21] << 8).toString(16).padStart(4, '0')}`; }
  taken(h, r, part, to, bytes) {
    this.writes.push({ part, to: to === null ? null : h8(to), bytes });
    h.finish(r, { d0: 0 });
  }
  // the power lever is only a switch to the update until its end looks at it: its off makes no power-off before the
  // final wait, nor when that began with the lever off (its on is then the change that restarts the camera)
  holds_power() { return this.running && this.first_look !== 'on'; }
  // the display's layers, as the display controller's banks hold them: a change during the update is a new picture for
  // the player, which draws no other here (no GUI step and no engine command follows; player.mjs marks)
  look() {
    const d = DEVICE[this.s.device];
    if (!d) return;
    const key = JSON.stringify([...this.lab.vsc.bank(d.channel, true)].filter(([n]) => /^(IMG|OSD|MIX|CTRL)/.test(n)));
    if (key !== this.planes) { this.planes = key; this.pictures++; }
  }
  // for the step's record, the status and the summary; null before the update began
  doc() {
    if (!this.running) return null;
    const n = this.writes.length;
    const text = this.verdict === null ? 'the camera is checking the update file'
      : this.verdict === 'OK' ? `the camera shows OK, but this is a simulation: ${n ? `the ${n} write${n > 1 ? 's' : ''} it asked for ${n > 1 ? 'were' : 'was'} recorded and not done` : 'it wrote nothing'}, and the next start is the firmware it had (S-FWUPDATE)`
      : this.verdict === 'NG' ? `the camera refused the update file${n ? '' : ' and wrote nothing'}`
      : 'the update stopped at a part that shows no picture for its error';
    return { requests: this.requests.map((x) => ({ ...x })), verdict: this.verdict, codes: this.codes.map((c) => `0x${c.toString(16)}`), writes: this.writes.map((x) => ({ ...x })), text };
  }
}
