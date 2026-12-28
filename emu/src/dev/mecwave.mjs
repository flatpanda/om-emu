// The mechanism unit's two pulse channels at 0x9b900540 and 0x9b9005c0 ("lsnc", src/dev/mec.mjs's block; docs/hle-gaps/
// 4.2.md 4.2.27, 7.md 7.2; E143, D unless tagged), which the lens driver programs for the lens's sync once the front end
// has frames: from 0x502c9635 through 0x5010fd8e and the set-up 0x5010daf8, on SSG1's line event 2. They are there only
// with the camera front end (S-CAMFE: src/dev/camfe.mjs attaches them); without it the block refuses them as before. The
// names are the firmware's own (the shell's `mec lsnc prm_chk`, 0x519d8b30..0x519d8f60, prints the driver's record; the
// set-up stores its fields here). Channel 1 / 2:
//   +0x540             HD_pol bits 1:0, VD_pol bit 4, for both (0: the falling edge)
//   +0x548 / +0x5c0    go: 1 a start (0x5010e259, 0x5010e275), 0 a reset (0x5010e24f, 0x5010e26b)
//   +0x54c / +0x5c4    1 an abort (0x5010e2b4, 0x5010e2c2)
//   +0x550 / +0x5c8    stph bits 1:0 and rpph bits 7:4, the phases before the round and in it
//   +0x554 / +0x5cc    plschg_cnt, how many changes of the pulse (0: no end); +0x558 / +0x5d0 vd_cyc (0; ?)
//   +0x55c / +0x5d4    1 with a change of the parameters (prm_chg) in place of a start
//   +0x564 / +0x5dc    the state: the driver starts in 0 only, aborts and changes in 1..4 only and resets in 1..5
//                      (0x5011018b..0x501101c3); the lens's change of sync waits, ten times at most, for channel 1's 4
//                      (0x502c7d47, 0x502c9867)
//   +0x568 / +0x5e0    dly_vd, the VDs before the first delay; +0x56c / +0x5e4 dly_cnt, that delay's HDs
//   +0x570.. / +0x5e8..  st_cnt[3]; +0x57c.. / +0x5f4.. rp_cnt[12]: the phases' HDs, 24 bits each
//   +0x5ac / +0x624    17 bits, one an edge in that order (1 + 1 + 3 + 12): which raise the channel's interrupt 2;
//   +0x5b8, +0x5bc / +0x630, +0x634  the same form for something else (0)
//   +0x010, +0x01c     status, written to clear, and enable, channel 1's four bits and channel 2's four above them:
//                      IRQ 13 (0x5010bef1, attached at 0x5010b923). The driver has a callback on channel 1's interrupts 1
//                      and 2 and on channel 2's 2
// The power-on's channel 1 has the round 315 + 10213 = 10528 HDs, twice VMAX, and channel 2 the round 5264, VMAX, after
// a delay of 3609 (X): HD is SSG1's line, VD its frame.
// A-MECWAVE-1 (I): the HDs and VDs are SSG1's, dly_vd 1 is the next VD; mask bit 0 is the last VD waited for, bit 1 the
// first delay's end, bit 5 + k the end of the round's phase k; interrupt 1 comes at the end of each round, which channel
// 1 needs, as its mask names the start alone; an abort ends it with the round. The states: 1 before the start, 4 in the
// round, 5 aborted. A change (X: at S1, channel 2's round as it was with a delay a little shorter and dly_vd 0) waits for
// the round's end and puts its delay before the next one, in state 4 all the while. Interrupts 0 and 3 have no callback
// and are not raised. The pulses themselves go nowhere: S-LENSMCU sees no sync signal.
export const WAVE_IRQ = 13, WAVE_STATUS = 0x010, WAVE_ENABLE = 0x01C;
const POLARITY = 0x540, PHASES = 12;
// a channel's words: from its base (1's 0x540, 2's 0x5b8, so that both have one form), but for the masks
const CHANNELS = [
  { name: 'ch1', base: 0x540, mask: 0x5AC, others: [0x5B8, 0x5BC], shift: 0 },
  { name: 'ch2', base: 0x5B8, mask: 0x624, others: [0x630, 0x634], shift: 4 },
];
const GO = 0x8, ABORT = 0xC, PH = 0x10, ZEROS = [0x14, 0x18], CHANGE = 0x1C, STATE = 0x24, DLY_VD = 0x28, DLY = 0x2C, ST = [0x30, 0x34, 0x38], RP = 0x3C;

export class WaveUnit {
  // host: { irq(level), alarm(key, line), drop(key), vd(): the next VD's line, refuse(why): throws }; lines counted over
  // the frames
  constructor(host) {
    this.host = host;
    this.status = 0;
    this.words = new Map([[WAVE_ENABLE, 0], [POLARITY, 0]]);
    this.out = CHANNELS.map((o) => ({ ...o, state: 0, ending: false, change: null, steps: [], delay: 0, at: 0, rounds: 0 }));
    for (const o of this.out) {
      for (const k of [GO, ABORT, PH, ...ZEROS, CHANGE, DLY_VD, DLY, ...ST]) this.words.set(o.base + k, 0);
      for (let k = 0; k < PHASES; k++) this.words.set(o.base + RP + 4 * k, 0);
      for (const k of [o.mask, ...o.others]) this.words.set(k, 0);
    }
  }
  update() { this.host.irq((this.status & this.words.get(WAVE_ENABLE)) !== 0); }
  raise(o, n) { this.status |= 1 << n + o.shift; this.update(); }
  // a word's value, or undefined: not one the firmware reads (a debugger sees every word)
  read(off, dbg) {
    if (off === WAVE_STATUS) return this.status;
    const o = this.out.find((x) => off === x.base + STATE);
    if (o) return o.state;
    return off === WAVE_ENABLE || dbg ? this.words.get(off) : undefined;
  }
  // false: not a word of the outputs
  write(off, v) {
    if (off === WAVE_STATUS) { this.status &= ~v; this.update(); return true; }
    if (!this.words.has(off)) return false;
    this.words.set(off, v);
    if (off === WAVE_ENABLE) this.update();
    for (const o of this.out) {
      if (off === o.base + GO) { if (v === 1) this.start(o); else if (v === 0) this.stop(o); else this.host.refuse(`the pulse channel ${o.name}'s go word ${v}`); }
      if (off === o.base + ABORT) { if (v !== 1) this.host.refuse(`the pulse channel ${o.name}'s abort word ${v}`); o.ending = o.state === 4; if (o.state === 1) this.end(o); }
    }
    return true;
  }
  start(o) {
    const w = (k) => this.words.get(o.base + k), no = (why) => this.host.refuse(`the pulse channel ${o.name} started ${why}`);
    const change = w(CHANGE) === 1, n = w(PH) >>> 4;
    if (o.state !== (change ? 4 : 0) || w(CHANGE) > 1 || o.ending || o.change) no(`in its state ${o.state} with prm_chg ${w(CHANGE)}`);
    if ((w(PH) & 0xF) !== 0 || this.words.get(POLARITY) !== 0 || w(DLY_VD) !== (change ? 0 : 1) || [...ZEROS, ...ST].some((k) => w(k) !== 0)
      || o.others.some((k) => this.words.get(k) !== 0)) no(`with a word not seen: dly_vd ${w(DLY_VD)}, phases ${w(PH)}`);
    const steps = Array.from({ length: Math.min(n, PHASES) }, (_, k) => w(RP + 4 * k)), delay = w(DLY);
    if (n === 0 || n > PHASES || steps.some((s) => s === 0)) no(`with ${n} phases of [${steps}] lines`);
    if (change) { o.change = { steps, delay }; return; }
    o.steps = steps; o.delay = delay; o.rounds = 0; o.state = 1;
    o.at = this.host.vd();
    this.host.alarm(o.name, o.at);
    o.phase = -2;                     // -2: the start, -1: the first delay's end, k: step k's end
  }
  stop(o) { o.state = 0; o.ending = false; o.change = null; this.host.drop(o.name); }
  end(o) { o.state = 5; o.ending = false; o.change = null; this.host.drop(o.name); }
  masked(o, bit) { if (this.words.get(o.mask) >>> bit & 1) this.raise(o, 2); }
  // the line an output waited for has come
  alarm(name) {
    const o = this.out.find((x) => x.name === name);
    if (o.phase === -2) { o.state = 4; this.masked(o, 0); o.phase = o.delay ? -1 : 0; }
    else if (o.phase === -1) { this.masked(o, 1); o.phase = 0; }
    else {
      this.masked(o, 5 + o.phase);
      if (++o.phase === o.steps.length) {
        o.phase = 0; o.rounds++; this.raise(o, 1);
        if (o.ending) return this.end(o);
        if (o.change) { ({ steps: o.steps, delay: o.delay } = o.change); o.change = null; o.phase = o.delay ? -1 : 0; }
      }
    }
    o.at += o.phase === -1 ? o.delay : o.steps[o.phase];
    this.host.alarm(o.name, o.at);
  }
}
