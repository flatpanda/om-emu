// S-WBMOVOLD, A-WBMOVOLD-1 (docs/hle-gaps/4.3.md 4.3.125): the white balance of the live view on E137, E144 and E148, whose
// CPU 2 the lab does not run: WB_MOV's own handlers and evaluation, called on CPU 0. E143's addresses, D unless tagged; the
// three bodies' code has the same form (E144's evaluation: 0x503441fe). The handlers, the calls and the context are read
// from the task's start function (src/fw/facts-wbmov.mjs wbMover):
//   S-WBMOVOLD    the task's loop (0x5046aab2) puts a request's command into its context and calls the handler of its state:
//                 0x5046b27b in state 0, 0x5046b3b2 in state 1. The lab does the same: command 1 as the live view shows the
//                 scene (the first time 6, which first sets the start gains from the settings, as the task's start does:
//                 E144 0x50344d47, E143 0x5046c794), commands 4 and 5 every 400 and 200 ms after it (the task's two timers,
//                 which its 0x5046cefa arms and 0x5046cf17 cancels), command 2 as the live view goes: for the menu, and for
//                 playback, which ends the shooting service (camapp.mjs SHOOTING_END). Its question for the last sensor
//                 frame (0x5042de08) gets S-WBFRAME's answer. The two timer calls and the reply to TAKE
//                 (0x5046cf6e) return at once: SC_TTIMER does not run, and TAKE did not ask
//   A-WBMOVOLD-1  (I) the task's requests come as on E143, where TAKE sends them (X); a movie's frame has the still through's
//                 size of thumbnail (row 2: 96 x 54, columns 0 to 71), with the movie's step; and the picture takes the
//                 task's smoothed gains (0xa32ede50 R, +2 B, +4 Gr) in auto, IMG_PRECON's for a preset, CWB or a one-touch
//                 slot otherwise, as 0x5046ac35 does. The slot is the still's (kind 2) or the movie's (3) by the
//                 firmware's own function (0x5046cf96, E144 0x50345548, E148 0x50349f89: setting 34129, 1 at Movie, unless
//                 another setting says which); E137 has one set of slots and no such function. A still's file has the live
//                 view's gains at the release: the shot's record, from which REC's own step (E144 0x503f0152) evaluates a
//                 still, is TAKE_MAIN's, whose still states the lab does not run there
import { A, MODEL, isUnmapped } from '../fw/model.mjs';
import { wbMover } from '../fw/facts-wbmov.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { hex8 as h8 } from '../util/hex.mjs';
import { thumbScale } from './rawframe.mjs';
import { LiveWB, LiveWbError, u16 } from './livewb.mjs';

export const OLD_WB = ['E137', 'E144', 'E148'];
const THROUGH = 0xA32EDE94, SMOOTHED = 0xA32EDE50, GREY = 0x50483D8A, GET = 0x500417DA, KELVIN = 0x5039821C;
// the data block's bytes there: the gains in use stand behind it in the context (+12 + 44; E143 +12 + 56)
const BLOCK = 44, FIRST = 6, START = 1, STOP = 2, TIMERS = [[4, 400e6], [5, 200e6]], ROW = 2 | 0x10, LIMIT = 20000000, UNITY = 128;
const SET = { mode: 33057, preset: 33073, slot: 36417, choice: 35425, kelvin: 36642 }, AUTO = [0, 4], ASK = { 1: 0, 2: 2, 3: 1 };

const moverOf = (lab) => ruleOf(lab.image, 'wbMover', () => wbMover(lab.image));

// why this body's live view has no white balance by S-WBMOVOLD, or null
export function oldWbRefusal(s) {
  const where = `docs/hle-gaps/4.3.md 4.3.125`;
  if (!s.camapp || !s.storage?.rec) return `the camera application or the card does not run (${where})`;
  const mover = moverOf(s.lab);
  if (mover.skip) return `the task WB_MOV: ${mover.skip} (${where})`;
  const none = [THROUGH, SMOOTHED, GREY, KELVIN].find((a) => isUnmapped(A(a)));
  if (none) return `the port places no ${h8(none)} of E143's on ${MODEL} (${where})`;
  return thumbScale(s.lab.sim).skip ?? null;
}

export class OldLiveWB extends LiveWB {
  install() {
    const { lab } = this, { sim } = lab, at = this.at = moverOf(lab), back = (h, r) => h.finish(r, { d0: 0 });
    this.block_bytes = BLOCK;
    lab.hook(at.frame, (h, r) => {
      const api = { R: { 4: r.a0 }, read: (a, n) => sim.read(a, n), write: (a, b) => sim.write(a, b), done: () => { back(h, r); return 'go'; } };
      if (this.frame(api) === 'step') lab.passthrough(r);
    }, 'S-WBFRAME');
    for (const a of [at.arm, at.cancel, at.reply]) lab.hook(a, back, 'S-WBMOVOLD');
  }
  // (through_off is the menu's alone: in playback the scene's live view stands behind the picture)
  live() { return super.live() && this.s.camapp.shooting; }
  movie() { return this.s.movie_shooting(); }
  prepare() {
    this.grey = 4 * (this.call(A(GREY), { d0: 0 }).d0 & 0xFFFF);
    if (!this.grey || this.grey > 16383) throw new LiveWbError(`A-WBFRAME-1: WB_MOV's grey level is ${this.grey} of 14 bits`);
    this.now = { movie: this.movie(), row: ROW };
  }
  get(id, i = 0) { return this.call(A(GET), { d0: id, a0: 0, d1: i }).d0 & 0xFFFF; }
  // a request of the task's, as its loop hands it to the handler of its state
  request(command) {
    const { lab, at } = this, { sim } = lab, state = u16(sim, at.state);
    if (state > 1) throw new LiveWbError(`S-WBMOVOLD: WB_MOV is in state ${state}: only 0 and 1 are read`);
    sim.word(at.command, command);
    sim.write(A(THROUGH), new Uint8Array([this.now.movie ? 1 : 0]));
    sim.write(at.context, new Uint8Array(2));
    lab.call(state ? at.running : at.idle, { a0: at.context }, null, null, LIMIT);
    this.s.settle('S-WBMOVOLD');
    this.asked += 1;
  }
  gains_now() {
    const { lab } = this, { sim } = lab, mode = this.get(SET.mode);
    if (AUTO.includes(mode)) return [mode, 0, ...[0, 2, 4, 6].map((o) => u16(sim, A(SMOOTHED) + o))];
    const kind = mode === 2 && this.at.slot_kind !== null ? this.call(this.at.slot_kind).d0 & 0xFFFF : ASK[mode];
    if (kind === undefined) throw new LiveWbError(`A-WBMOVOLD-1: the white balance mode ${mode}: 0 to 4 are read`);
    const v = mode === 1 ? this.get(SET.preset) : mode === 2 ? this.get(SET.slot) - 1 : this.get(SET.kelvin, this.get(SET.choice));
    return [mode, 0, ...this.light.gains_of(kind, v)];
  }
  tick() {
    const { lab } = this, on = this.live(), mt = lab.sim.m;
    if (!on && !this.running) return false;
    const held = mt?.machineTime ? mt.timeHold(true) : false, now = lab.lab_time();
    try {
      if (!on) { this.request(STOP); this.running = false; this.acts += 1; return false; }
      this.prepare();
      if (!this.running) {
        this.request(this.asked ? START : FIRST);
        this.running = true;
        this.next = TIMERS.map(([command, period]) => [command, now + period, period]);
      } else {
        let k = 0;
        for (;;) {
          const t = this.next.reduce((a, b) => (b[1] < a[1] ? b : a));
          if (t[1] > now) break;
          if (k++ > 1000) throw new LiveWbError('S-WBMOVOLD: more than 1000 of its timers due at once');
          this.request(t[0]);
          t[1] += t[2];
        }
        if (!k) return false;
      }
      this.ask(); this.acts += 1;
      return true;
    } finally { if (mt?.machineTime) mt.timeHold(held); }
  }
  // the scene's light set: before the task's first look its gains are its start values', which a camera's init left
  lit() { if (this.live()) { this.prepare(); if (this.running) this.ask(); else this.tick(); } }
}
