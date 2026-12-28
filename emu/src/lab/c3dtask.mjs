// C3D on the OM-1's board (VSC kind 1: E143, E146, E147; docs/hle-gaps/4.2.md 4.2.19): the module that draws the
// GUI's wheels, dials and lines on the K3000 GPU, into a buffer the GUI shows as IMG2 (A-IMGARGB-1,
// src/dev/vsccompose.mjs). The GUI sends it 0 START, 1 UPDATE and 2 END, each with the address of the pointer to {kind
// u8, .., the parameter's address at +4}; an UPDATE's reply comes when its picture is finished, and the GUI then asks
// for the buffer it is in.
//   H-C3DSTART  the task C3D, on CPU 0, runs natively from the first request on: the kind gate, the wait of a START
//               while a drawing is on, the held replies of the UPDATEs, the state words DISPLAY asks for and the drawn
//               buffer's word are the firmware's
//   S-C3DEXE    the work C3D hands to CPU 1 is done in the lab at the send: C3D_EXE's drawing, a picture at once, and
//               C3D_UPDATE's message UPDATE_POST that it is finished
//   S-C3DDRAW   the picture, by the firmware's formulas and sprites (src/lab/c3ddraw.mjs)
//   S-C3DREQ    a picture the lab does not draw: a kind c3ddraw.mjs has no drawing of (PROFILE_SELECT on HDMI), or one
//               whose sprites the host's NAND extract lacks. A plane the display controller scales (the EVF's) is drawn
//               as the others, and how it is mixed is A-IMGARGB-2. A missing one's buffer is cleared, as every drawing
//               of the firmware begins (D), so the plane is transparent and the live view shows under it: the still
//               pipe uses the same memory, and after a picture it holds that picture's bytes (X; the mutant
//               c3d-uncleared leaves them). A kind C3D's gate refuses (D; ART_FILTER, which the mode dial's ART
//               selection asks for on all three bodies, X) gets no drawing on the camera either, but the GUI shows its
//               plane all the same (X), so the buffers of a START are cleared too while no drawing is on. What the
//               camera's memory holds there is not known (?)
import { C3D_KINDS, clearStart } from './c3d.mjs';
import { Sprites, drawPicture, parameterBytes } from './c3ddraw.mjs';
import { c3dModule, c3dSprites } from '../fw/facts-system.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { SVC } from './kernel.mjs';
import { startsFor } from './cpu1.mjs';
import { packRegs } from './sim.mjs';
import { TASK_CALLERS, TASK_STACKS } from './display.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { pack, u16 } from '../util/bytes.mjs';

// the GUI's request; what C3D sends to CPU 1's C3D_EXE: START and END, and each kind's drawing at DRAW + kind; what C3D_UPDATE sends back
const START = 0, EXE_START = 1, EXE_END = 2, DRAW = 3, UPDATE_POST = 3;
const DORMANT = 0x10, START_LIMIT = 200000;

// The module on the OM-1's board: C3D native, C3D_EXE and C3D_UPDATE in the lab. lab: the session's; queue: C3D's
// (apiQueues().C3D); note(text): the session's log; record(atlas): an atlas's bytes from the host's NAND, or null
// (src/lab/resnand.mjs ResNand.sprites); mutant: the session's.
export class C3dTask {
  constructor(lab, queue, note, record, mutant = null) {
    this.lab = lab; this.queue = queue; this.note = note; this.record = record; this.mutant = mutant;
    this.tid = 0;                    // H-C3DSTART: the task's id once started
    this.words = null;               // the module's words (src/fw/facts.mjs c3dModule)
    this.kind = null;                // the kind C3D_EXE was started for; null: none
    this.size = [0, 0];              // the surface START asks for, in pixels
    this.pictures = 0;               // S-C3DEXE: the pictures finished, and those of the drawing that is on
    this.turn = 0;
    this.last = null;                // the last picture: {kind, param (its parameter's address), buffer}
    this.drawn = 0;                  // S-C3DDRAW: the pictures drawn
    this.undrawn = [];               // S-C3DREQ: the kinds with a picture not drawn, by name, each once
    this.refused = [];               // S-C3DREQ: the kinds of the STARTs whose buffers were cleared and that began
                                     // nothing, by name, each once
    this.asked = null;               // the last such START, until C3D_EXE is started for it or C3D gets its next message
    this.sprites = null;
    this.draws = 0;                  // (S-C3D's count: never here)
  }
  // H-C3DSTART: at the first request (r: the sender's registers, put back after), so that a session that asks C3D for
  // nothing is as it was. The boot starts the task and it waits on its queue; its init only clears words that are 0
  // here already (D)
  start(r) {
    const lab = this.lab, hits = startsFor(lab.image).filter((x) => x.name === 'C3D');
    if (hits.length !== 1 || hits[0].word === null) throw new FirmwareError(`H-C3DSTART: the block starts "C3D" at ${hits.map((x) => h8(x.site)).join(', ') || 'no site'}, want one by an id word`);
    const b = lab.sim.read(hits[0].word, 2), tid = b[0] | b[1] << 8, entry = tid ? lab.nk.entry(tid) : null, words = ruleOf(lab.image, 'c3dModule', () => c3dModule(lab.image));
    if (entry === null || lab.nk.state(tid) !== DORMANT || !words) throw new FirmwareError(`H-C3DSTART: the id word ${h8(hits[0].word)} names task ${tid} (${entry === null ? 'no entry' : `${h8(entry)}, state 0x${lab.nk.state(tid).toString(16)}`}), not a dormant one, or the block has no C3D words`);
    const saved = { ...r };
    lab.lt.allow.add(entry);
    this.tid = tid; this.words = words;
    const rc = lab.call(SVC.act_tsk, { d0: tid }, null, null, START_LIMIT, null, [TASK_CALLERS[lab.depth], TASK_STACKS[lab.depth]]).d0 | 0;
    if (lab.sim.packet('G' + packRegs(saved)) !== 'OK') throw new FirmwareError('H-C3DSTART: the registers could not be put back');
    if (rc !== 0) throw new FirmwareError(`H-C3DSTART: act_tsk(${tid}) = ${rc}`);
    this.note(`H-C3DSTART: C3D (task ${tid}, ${h8(entry)}) started at its first request`);
  }
  // a message to C3D after a cleared START that C3D_EXE was not started for: the gate refused that one
  settle() {
    if (this.asked?.first) this.note(`C3D refuses ${this.asked.name}: nothing is drawn, its plane stays empty (S-C3DREQ), cleared of ${this.asked.held} bytes the memory held`);
    this.asked = null;
  }
  // C3D's own sends, by the running task and a queue of CPU 1's
  own(q) { return this.tid !== 0 && (q & 0x7000) === 0x1000 && this.lab.lt.current() === this.lab.nk.tcb(this.tid); }
  // a synchronous send (r at the entry of OlyMsgSndSync): one to C3D goes on natively, C3D's END to C3D_EXE is done at
  // once. True where it was taken
  sync(h, r) {
    const q = r.d0 & 0xFFFF;
    if (q === this.queue) {
      if (!this.tid) this.start(r);
      this.settle();
      if (r.d1 >>> 0 === START && this.kind === null && this.mutant !== 'c3d-uncleared') {
        const sim = this.lab.sim, request = sim.u32(r.a0 >>> 0) >>> 0, kind = sim.read(request, 1)[0], held = clearStart(sim, sim.u32(request + 4) >>> 0);
        if (held !== null) {
          const name = C3D_KINDS[kind] ?? `kind ${kind}`, first = !this.refused.includes(name);
          this.asked = { name, held, first, sent: false };
          if (first) this.refused.push(name);
        }
      }
      this.lab.passthrough(r);
      return true;
    }
    if (!this.own(q)) return false;
    if (r.d1 >>> 0 !== EXE_END) throw new FirmwareError(`S-C3DEXE: C3D sends C3D_EXE command ${r.d1 >>> 0} and waits for it`);
    this.kind = null;
    h.finish(r, { d0: 0 });
    return true;
  }
  // a message (r at the entry of OlyQeWr): the first to C3D starts it (an asynchronous UPDATE; the message then goes
  // its way), C3D's own to C3D_EXE is done here. True where it was taken
  post(h, r) {
    const q = r.d0 & 0xFFFF, sim = this.lab.sim;
    if (q === this.queue) {
      if (this.asked && !this.asked.sent) this.asked.sent = true; else this.settle();     // (the synchronous send's own message)
    }
    if (q === this.queue && !this.tid) { this.start(r); return false; }
    if (!this.own(q)) return false;
    const at = sim.u32(r.a0 >>> 0) >>> 0, cmd = sim.u32(at + 8) >>> 0, param = sim.u32(at + 12) >>> 0;
    if (cmd === EXE_START) {
      // {kind + 1, 0, 0, width and height u16, device kind, status}: the module's own words from the width on (D)
      const kind = sim.u32(param) - 1, wh = sim.u32(param + 12);
      if (param + 12 !== this.words.width) throw new FirmwareError(`S-C3DEXE: START's record ${h8(param)} is not the module's`);
      this.kind = kind; this.size = [wh & 0xFFFF, wh >>> 16]; this.turn = 0;
      if (this.asked?.first) this.refused.pop();             // (that START was not refused)
      this.asked = null;
      h.finish(r, { d0: 0 });
      return true;
    }
    const kind = cmd - DRAW;
    if (kind < 0 || kind !== this.kind) throw new FirmwareError(`S-C3DEXE: C3D sends C3D_EXE command ${cmd} while ${this.kind === null ? 'nothing' : `kind ${this.kind}`} is on`);
    // the two buffers in turn, START's first one first (D, docs/hle-gaps/4.2.md 4.2.19)
    const buffer = sim.u32(this.words.buffers + 4 * (this.turn & 1)) >>> 0;
    this.last = { kind, param, buffer };
    this.draw(kind, param, buffer);
    this.turn += 1; this.pictures += 1;
    // C3D's own message, sent to C3D's queue instead: C3D_UPDATE's UPDATE_POST {0, 0, 3, the buffer} (D)
    sim.write(at, pack('<IIII', 0, 0, UPDATE_POST, buffer));
    sim.set_registers({ ...r, d0: this.queue });
    this.lab.passthrough(r);
    return true;
  }
  // one picture, whole: a cleared surface (bytes alpha, B, G, R; every drawing of the firmware begins with vgClear to
  // four zeros, D) and the kind's drawing on it (S-C3DDRAW), or nothing (S-C3DREQ)
  draw(kind, param, buffer) {
    const sim = this.lab.sim, [w, h] = this.size, layer = this.layer();
    const fits = layer.w <= w && layer.h <= h && layer.jump === w;
    const n = parameterBytes(kind), px = fits && n ? drawPicture(kind, sim.read(param, n), w, h, layer, this.tables()) : null;
    const out = px ?? new Uint8Array(4 * w * h);
    if (this.mutant === 'c3d-uncleared') {      // (the control: what the memory held shows where nothing is drawn)
      const held = sim.read(buffer, out.length);
      for (let i = 0; i < out.length; i += 4) if (!out[i]) out.set(held.subarray(i, i + 4), i);
    }
    sim.write(buffer, out);
    if (px) { this.drawn += 1; return; }
    const name = C3D_KINDS[kind] ?? `kind ${kind}`;
    if (!this.undrawn.includes(name)) {
      this.undrawn.push(name);
      this.note(`C3D is asked to draw ${name}${n && !fits ? ` for a plane of ${layer.w} x ${layer.h}, ${layer.jump} a row, on a surface of ${w} x ${h}` : ''}: not drawn, its plane stays empty (S-C3DREQ)`);
    }
  }
  // the layer the GUI last asked the module about, for its plane: {w, h: the part of the surface it shows, jump: the
  // surface's row in pixels, device: the display's kind} (D: the layer info function's record and argument)
  layer() {
    const b = this.lab.sim.read(this.words.layer, 6);
    return { w: u16(b, 0), h: u16(b, 2), jump: u16(b, 4), device: this.lab.sim.u32(this.words.device) };
  }
  tables() {
    if (this.sprites === null) {
      const { image } = this.lab, t = ruleOf(image, 'c3dSprites', () => c3dSprites(image));
      this.sprites = t ? new Sprites(t, (a, n) => this.lab.sim.read(a, n), this.record) : false;
    }
    return this.sprites || null;
  }
}
