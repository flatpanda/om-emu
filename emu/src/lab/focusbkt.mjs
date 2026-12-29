// Focus BKT in S-RELSEQ's release (camapp.mjs series_run; docs/model-survey.md finding 207): the lens's part of the
// series. On the camera TAKE_MAIN, TAKE_FOCUS and cam.c's still sequence make these calls (docs/hle-gaps/4.4.md 4.4.15:
// E143's), and under control camapp 1 none of them runs. The functions are the body's own: the AF library's (fact
// 'focusSeries') and the lens driver's aperture module, which takes a waiting focus target along with its drive. Each
// drive goes out to the lens on the mount (S-LENSMCU), which moves the scene's focus with it (lens.mjs frame)
import { FirmwareError } from './hle.mjs';
import { ruleOf } from '../fw/rules.mjs';
import { FLASH_VIEW } from '../fw/facts-const.mjs';
import { focusSeries } from '../fw/facts-focus.mjs';
import { FOCUS_SERIES, closeFocusBlock } from './take.mjs';

const BUDGET = 2000000;

export class FocusSeries {
  constructor(s, av) {
    const f = ruleOf(s.lab.image, 'focusSeries', () => focusSeries(s.lab.image));
    if (!f || !s.lens) throw new FirmwareError(`S-RELSEQ: Focus BKT ${f ? 'with S-LENS, which has no focus group (OM_EMU_LENS=native has, on a body with a native lens),' : 'without the AF library\'s plan of the series'} is not modelled`);
    this.s = s;
    this.f = f;
    closeFocusBlock(s);
    this.block = new Uint8Array(FOCUS_SERIES.block);                               // kind 0, no completion
    this.block.set([av & 0xFF, av >> 8 & 0xFF], FOCUS_SERIES.av_at);
    this.last = false;
    this.positions = [s.lens.mcu.position];
  }
  call(fn, regs = {}) { return this.s.lab.call(FLASH_VIEW + this.f[fn], regs, null, null, BUDGET); }
  // the lens stopped down, with the focus target where one waits, before a frame's exposure
  drive() {
    const { s } = this, { lab } = s;
    lab.call(FOCUS_SERIES.drive, { a0: lab.alloc(this.block, 4) }, null, null, BUDGET);
    s.settle('S-RELSEQ: the lens stopped down in a Focus BKT');
    if (lab.sim.read(FOCUS_SERIES.busy, 1)[0]) throw new FirmwareError('S-RELSEQ: the aperture module is still busy after the lens\'s drive in a Focus BKT');
  }
  // The first frame: the state cleared and the lens's zoom step kept, as the AF's code does it on the camera (E144:
  // 0x5076faba and 25 more, 0x5076fa5d; D), the lens stopped down where it stands, and then the plan of the steps,
  // whose two fields go to the shot's record there: it takes the lens's f-number as it stands (X, E144 and E148: a
  // step of 5 in place of 40 where the lens had not been stopped down before)
  first() {
    this.call('begin');
    this.call('reset');
    this.drive();
    this.step = this.plan();
  }
  // The plan of a frame, once a frame, as the capture request's fill calls it (E143 0x508c9d04, E142 0x5068493f; D). The
  // first makes the step, or the list of the frames' targets of a body that has one for this series (E142's and E140's
  // Focus Bracketing: up to 15 of them, nearer than the first focus and farther; its flag E142 0x622beb00), and each
  // counts the frame up (E142 0x506402a2), by which target takes its entry of the list (0x5063fbfa)
  // Returns the step
  plan() {
    const { lab } = this.s, out = lab.alloc(new Uint8Array(4), 4);
    this.call('plan', { a0: out, a1: out + 2 });
    const [lo, hi] = lab.sim.read(out, 2);
    return lo | hi << 8;
  }
  // a further frame: TAKE_FOCUS's target, one step farther, and the drive; the end test after it: at the range's end the
  // frame is the series' last (X, E143: 3, 0 and no more; docs/hle-gaps/4.3.md 4.3.74). From infinity, or for the list
  // from the near end, the first target is where the lens stands: a second file of the same focus (X; E143's own
  // sequence too), and at infinity the last. lensmcu.mjs took
  next() {
    const mcu = this.s.lens.mcu, from = mcu.position;
    mcu.driven = null;
    this.call('target');
    this.drive();
    if (!mcu.took(from)) throw new FirmwareError(`S-RELSEQ: Focus BKT: the lens did not move for the next frame (at ${from}, ${mcu.driven === null ? 'no drive' : `driven to ${mcu.driven}`}, the plan's step ${this.step})`);
    this.positions.push(mcu.position);
    this.plan();
    this.last = (this.call('end').d0 & 0xFF) === 1;
    if (from === 0 && mcu.position === from && !this.last) throw new FirmwareError(`S-RELSEQ: Focus BKT: the lens did not move for the next frame (at ${from}, the plan's step ${this.step}), and the series goes on`);
    return this.last;
  }
  // the series is over: the lens back where it stood
  back() {
    this.call('back');
    this.s.settle('S-RELSEQ: the lens back after a Focus BKT');
  }
}
