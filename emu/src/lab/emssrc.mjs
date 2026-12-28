// S-EMSMOTION: how far what LAF follows has moved between two frames (docs/hle-gaps/4.4.md 4.4.23): the EMS1 engine's
// answer (S-EMS1, src/dev/ems1.mjs, which runs no computation) for the areas of LAF's chase cycle, from S-SCENE's own
// subjects. With 0 everywhere the engine says at every frame that the subject stands still, and that this is certain:
// LAF then keeps its frame there, whatever the colour tracker found (X; mdet_laf_judge_priority_coordinates
// 0x50826e41).
//
// The formats (D, E143, but where I is said; a channel's registers at its page + the offset):
//   +0x060, +0x064  where the search begins, +0x078, +0x07c where the pattern does: each (pixel + 1) << 6 in the
//            engine's image (mdet_laf_exec_ems1's area words, 0x5083c591)
//   +0x068, +0x06c  the step from block to block, << 11
//   +0x090   {blocks across, down, a block's width / 8 - 1, its height / 8 - 1}, a byte each (I: 5, 5, 2, 2 where LAF
//            has 5 x 5 blocks of 24, X), +0x094 {the image's reduction bits 0..3 (I: 2 where LAF's is 2, X), how far it
//            searches each way in bits 8..15 and 16..23, reduced pixels}
//   +0x0c0   the image's size {width, height << 16}, less 0 (I: 896 x 664, LAF's 0xa337f92a, X)
//   +0x260   the frame before, +0x264 the new one, each an address >> 4 (I, X: a run's +0x264 is the next one's +0x260)
//   +0x280   the blocks' records, +0x284 the summary, each an address >> 4
// The summary (0x501a89c5, read by LAF at 0x5083c80e): the word +4 {dx bits 0..7, dy bits 8..15 (signed), bits 16..25,
// bits 28..31: not 0 where the motion is not to be trusted (0x5083d7eb)}. LAF adds dx times the reduction (0xa337f9d0,
// 0x5083d356), less its word 0xa337f942 (not read further), to its area's place (0x5083dac1). The other words and the
// blocks' records stay as they are: 0, no reader but LAF's own log (0x5083c977).
//
// A channel's answer is the motion, between the two images, of the subject the pattern's middle was on in the one
// before (trcsrc.mjs thingAt); on none, 0: S-SCENE's ground stands still but for its pan, which moves the camera and is
// not told (A-EMSMOTION-1, I). Each place is rounded to the reduced image's pixel before the difference, so no error
// adds up. A subject that is gone, or went further than the search, is answered with 0 and the distrust bit 28.
import { thingAt } from './trcsrc.mjs';

const REG = { at: 0x78, step: 0x68, blocks: 0x90, reach: 0x94, size: 0xC0, before: 0x260, now: 0x264, sum: 0x284 };
const PAGE = 0x400, KEPT = 8, DISTRUST = 1 << 28;

export class EmsSource {
  // bus: the machine's, for the engine's own writes; things: () => the subjects in view, trcsrc.mjs's
  constructor(bus, things) {
    this.bus = bus; this.things = things;
    this.frames = new Map();    // an image's address >> 4 -> the subjects in it, as they were when it was the new one
    this.moved = 0; this.still = 0; this.lost = 0;
    this.last = null;           // the last answer: {channel, layer, dx, dy, lost}
  }
  get used() { return this.moved + this.still + this.lost > 0; }
  // a new tracking: the images' buffers go round, so an address kept from the last one names an older picture
  restart() { this.frames.clear(); }
  // the engine's hook, at a run's end: LAF's areas are the channels 1 and on (X; 0 is MDET's whole frame)
  run(channels, p) {
    for (let k = 1; k < 5; k++) if (channels >>> k & 1) this.answer(k, (o) => p[PAGE * k + o] >>> 0);
  }
  answer(k, reg) {
    const now = this.things();
    // an image no run has had as the new one, a tracking's first: the frame just before, so what is in view now
    if (!this.frames.has(reg(REG.before))) this.frames.set(reg(REG.before), now);
    const before = this.frames.get(reg(REG.before));
    this.frames.delete(reg(REG.now));
    this.frames.set(reg(REG.now), now);
    while (this.frames.size > KEPT) this.frames.delete(this.frames.keys().next().value);
    const to = (reg(REG.sum) << 4) >>> 0;
    if (!to) return;
    const cut = reg(REG.reach) & 0xF, a = this.motion(reg, before, now, cut);
    this.last = { channel: k, ...a };
    this[a.lost ? 'lost' : a.dx || a.dy ? 'moved' : 'still'] += 1;
    const word = ((a.dx & 0xFF) | (a.dy & 0xFF) << 8 | (a.lost ? DISTRUST : 0)) >>> 0;
    this.bus.write(to + 4, Uint8Array.of(word, word >>> 8, word >>> 16, word >>> 24));
  }
  motion(reg, before, now, cut) {
    const size = [reg(REG.size) & 0xFFFF, reg(REG.size) >>> 16], full = [640, 480];
    const across = (i) => (reg(REG.step + 4 * i) >>> 11) * ((reg(REG.blocks) >>> 8 * i & 0xFF) - 1) + ((reg(REG.blocks) >>> 16 + 8 * i & 0xFF) + 1) * 8 * cut;
    const middle = [0, 1].map((i) => ((reg(REG.at + 4 * i) >>> 6) - 1 + across(i) / 2) * full[i] / size[i]);
    const t = thingAt(before, middle);
    if (!t) return { layer: null, dx: 0, dy: 0, lost: false };
    // the same point of the subject in both images; of a wrapped layer's two copies the nearer one
    const at = [0, 1].map((i) => (middle[i] - t.box[i]) / (t.box[i + 2] - t.box[i]));
    const point = ({ box }) => [0, 1].map((i) => box[i] + at[i] * (box[i + 2] - box[i]));
    const far = (x) => { const q = point(x); return Math.hypot(q[0] - middle[0], q[1] - middle[1]); };
    const mine = now.filter((x) => x.layer === t.layer);
    if (!mine.length) return { layer: t.layer, dx: 0, dy: 0, lost: true };
    const q = point(mine.reduce((a, b) => (far(b) < far(a) ? b : a)));
    const [dx, dy] = [0, 1].map((i) => { const px = (v) => Math.round(v * size[i] / full[i] / cut); return px(q[i]) - px(middle[i]); });
    const reach = [reg(REG.reach) >>> 8 & 0xFF, reg(REG.reach) >>> 16 & 0xFF];
    if (Math.abs(dx) > reach[0] || Math.abs(dy) > reach[1]) return { layer: t.layer, dx: 0, dy: 0, lost: true };
    return { layer: t.layer, dx, dy, lost: false };
  }
}
