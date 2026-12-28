// The sound IC's signal enhancement in front of the DACs on the speaker's path (S-WM8946, A-WM8946-3;
// docs/hle-gaps/4.5.md 4.5.10), run by the output stage (codecgain.mjs). By the public part's data sheet (WM8962B, Rev
// 4.2) the DACs' digital volume and the mono mix come first (Figure 29), then, one behind the other, the 5-band
// equaliser, the DRC, and four functions of the chip's DSP (the drawing under Figure 31), which a play list never
// enables (no list writes R16384 to R16895, D).
//
// The equaliser (R335 to R355 for the left DAC, R356 to R375 for the right one). R335 bit 0 turns it on: the speaker's
// start lists write it from the property 30194's element 0 (0x60dc49bc entry 30, D), 1 by default; the headphone's
// writes 0 (0x60dc4fbc entry 1), a recording's 4 (0x60dc2750). A band's gain is a code less 12 dB (Tables 53 and 54).
// What its other words mean the data sheet leaves to a tool of the maker's; the forms below are I, from two sets that
// agree with them: the part's reset values, whose A and B give the frequencies of the data sheet's Table 52 (within 6%)
// and whose N is what a filter of gain g at its centre needs, and the firmware's words for 48 and 96 kHz, which give
// the same frequencies. A and B are signed with 12 fraction bits, the word in front of PG has 10 and PG 15, and only
// the product N of those two counts. With g the gain as a factor:
//   band 1     1 + (g - 1) N (1 + z^-1) / (1 - A z^-1)              what lies below its corner
//   bands 2..4 1 + (g - 1) N (1 - z^-2) / (1 - A z^-1 - B z^-2)     a peak or a dip around its centre
//   band 5     1 + (g - 1) N (1 - z^-1) / (1 - A z^-1)              what lies above its corner
// Assumed (A-WM8946-3): the bands run one behind the other, and a cut has the same form as a lift. At a band's own
// centre neither changes anything.
//
// The DRC (R276 to R280, one block for playing and recording), only with --speaker-drc on (off by default: nobody has
// compared it with a camera, and it changes every sound of the speaker: with the driver's words a quiet one is 19.5 dB
// louder and what lies above -21.75 dB comes out at -2.25 dB). R276 bit 1 puts it in the DACs' path and bit 0 turns it
// on, which the speaker's list does last (0x60dc49bc entry 57, from the property 29858's element 1, 1 by default); the
// headphone's clears bit 0 (0x60dc4fbc entry 0), D. The fields and their scales are the data sheet's Tables 38 to 44:
//   R279  the knee, input [10:5] and output [4:0], -0.75 dB a code
//   R278  the slope above it [5:3] and below it [2:0]
//   R277  the largest gain [1:0], the smallest [4:2]; the time the gain takes for 6 dB, up [8:5] and down [12:9]
// The gain it wants for a level is the curve's output less the level, inside the two limits; the gain itself moves
// there by at most 6 dB in the time of its direction.
// A-WM8946-4, what the data sheet does not say and is assumed: the level is the mean square over RMS_S (it has "the
// average (RMS) signal amplitude over a period of time"), and 0 dB is a full-scale sine's; the gain moves evenly in dB;
// it starts at the gain for silence, as the DRC runs before the first sample; with both DACs on each has its own.
// The functions the driver leaves off (R276 bits 2, 3, 4, 7: anti-clip, quick release, the second knee, the noise gate;
// bit 5, the signal detector) and codes the data sheet reserves are Unported.
import { Unported } from '../core/mem.mjs';
import { hex } from '../util/hex.mjs';

const ENABLE = 0x01, SHARED_RIGHT = 0x02, SHARED = 0x04, FLAT = 12, GAIN_MAX = 24, EQ_AT = [335, 356], EQ_WORDS = 20;
const s16 = (v) => v << 16 >> 16;

// the five gain codes in the first two words of a side's set
const gainCodes = ([a, b]) => [a >>> 11 & 31, a >>> 6 & 31, a >>> 1 & 31, b >>> 11 & 31, b >>> 6 & 31];
// the equaliser as the registers stand: per DAC its 20 words (two of gains, 18 of the bands), the bands' from the side
// R335 has both take where it does; null where it is off or every gain is 0 dB
export function eqWords(regs) {
  const on = regs.get(EQ_AT[0]);
  if (!(on & ENABLE)) return null;
  const set = (side) => Array.from({ length: EQ_WORDS }, (_, i) => regs.get((side ? EQ_AT[1] : EQ_AT[0] + 1) + i)), own = [set(0), set(1)];
  const words = own.map((w, side) => [...w.slice(0, 2), ...own[on & SHARED ? (on & SHARED_RIGHT ? 1 : 0) : side].slice(2)]);
  return words.some((w) => gainCodes(w).some((c) => c !== FLAT)) ? words : null;
}
// the sections of one DAC that are not flat: {num: the three factors of x, a, b}
export function eqSections(words) {
  const out = [], codes = gainCodes(words);
  let at = 2;
  for (let band = 0; band < 5; band++) {
    const peak = band > 0 && band < 4, w = words.slice(at, at += peak ? 4 : 3), code = codes[band];
    if (code > GAIN_MAX) throw new Unported(`the sound IC's equaliser: band ${band + 1} has the gain code ${code}, which the data sheet reserves (0 to ${GAIN_MAX})`);
    if (code === FLAT) continue;
    const n = (10 ** ((code - FLAT) / 20) - 1) * s16(w.at(-2)) / 1024 * w.at(-1) / 32768;
    out.push({ num: peak ? [n, 0, -n] : [n, band ? -n : n, 0], a: s16(w[0]) / 4096, b: peak ? s16(w[1]) / 4096 : 0 });
  }
  return out;
}
class Equaliser {
  constructor(words) { this.bands = eqSections(words).map((s) => ({ ...s, x1: 0, x2: 0, y1: 0, y2: 0 })); }
  step(x) {
    for (const s of this.bands) {
      const y = s.num[0] * x + s.num[1] * s.x1 + s.num[2] * s.x2 + s.a * s.y1 + s.b * s.y2;
      s.x2 = s.x1; s.x1 = x; s.y2 = s.y1; s.y1 = y;
      x += y;
    }
    return x;
  }
}

const DRC_AT = 276, DRC_PLAY = 0x03, DRC_OTHER = [[2, 'anti-clip'], [3, 'quick release'], [4, 'the second knee'], [5, 'the signal detector'], [7, 'the noise gate']];
const SLOPE_ABOVE = [1, 1 / 2, 1 / 4, 1 / 8, 1 / 16, 0], SLOPE_BELOW = [1, 1 / 2, 1 / 4, 1 / 8, 0], GAIN_TOP = [12, 18, 24, 36], GAIN_LOW = [0, -12, -18, -24, -36];
// Table 42: the first code's time for 6 dB, each next one twice as long
const UP_S = 1.45e-3, DOWN_S = 181e-6, DOWN_CODES = [1, 11], KNEE_IN_MAX = 60, KNEE_OUT_MAX = 30, RMS_S = 0.01, SILENCE_DB = -120;
// the DRC's five words where it is on in the DACs' path, else null
const drcWords = (regs) => ((regs.get(DRC_AT) & DRC_PLAY) === DRC_PLAY ? [0, 1, 2, 3, 4].map((i) => regs.get(DRC_AT + i)) : null);
// its words as {want: level in dB -> the gain in dB, up, down: seconds for 6 dB}
export function drcCurve([r276, r277, r278, r279]) {
  const no = (what) => { throw new Unported(`the sound IC's DRC (--speaker-drc on): ${what}`); };
  for (const [n, name] of DRC_OTHER) if (r276 >>> n & 1) no(`${name} is on (R276 = ${hex(r276)} bit ${n})`);
  const field = (what, table, code) => table[code] ?? no(`${what} has the code ${code}, which the data sheet reserves`);
  const above = field('the slope above the knee', SLOPE_ABOVE, r278 >>> 3 & 7), below = field('the slope below the knee', SLOPE_BELOW, r278 & 7);
  const top = GAIN_TOP[r277 & 3], low = field('the smallest gain', GAIN_LOW, r277 >>> 2 & 7);
  const down = r277 >>> 9 & 15, from = r279 >>> 5 & 63, to = r279 & 31;
  if (down < DOWN_CODES[0] || down > DOWN_CODES[1]) no(`the attack has the code ${down}, which the data sheet reserves`);
  if (from > KNEE_IN_MAX || to > KNEE_OUT_MAX) no(`the knee has the codes ${from} and ${to}, one of which the data sheet reserves`);
  const want = (level) => { const over = level + 0.75 * from; return Math.max(low, Math.min(top, -0.75 * to + over * (over > 0 ? above : below) - level)); };
  return { want, up: UP_S * 2 ** (r277 >>> 5 & 15), down: DOWN_S * 2 ** (down - 1) };
}
class Drc {
  constructor(words, rate) {
    const { want, up, down } = drcCurve(words);
    this.want = want; this.up = 6 / (up * rate); this.down = 6 / (down * rate);            // dB a sample
    this.keep = Math.exp(-1 / (RMS_S * rate)); this.square = 0; this.db = want(SILENCE_DB);
  }
  step(x) {
    this.square = this.square * this.keep + x * x * (1 - this.keep);
    const level = Math.max(SILENCE_DB, 10 * Math.log10(2 * this.square / 32768 ** 2)), to = this.want(level);
    this.db = to < this.db ? Math.max(to, this.db - this.down) : Math.min(to, this.db + this.up);
    return x * 10 ** (this.db / 20);
  }
}

// what the registers have in the path, a plain value to compare: {eq, drc}, each its words or null, or null where
// nothing changes the sound. drc false: the DRC left out (--speaker-drc off, the default)
export function speakerFx({ regs }, drc = false) {
  const fx = { eq: eqWords(regs), drc: drc ? drcWords(regs) : null };
  return fx.eq || fx.drc ? fx : null;
}
// the path's state over a sound: run(fx, dac, x) takes one sample of a DAC, held at full scale behind the path, as the
// DAC would. A change of the path's words starts it anew
export class SpeakerPath {
  constructor() { this.leveled = 0; this.clear(); }                      // leveled: samples the DRC took
  clear() { this.fx = null; this.dacs = [null, null]; }
  run(fx, dac, x, rate) {
    if (fx !== this.fx || rate !== this.rate) { this.clear(); this.fx = fx; this.rate = rate; }
    const d = this.dacs[dac] ??= [fx.eq && new Equaliser(fx.eq[dac]), fx.drc && new Drc(fx.drc, rate)].filter(Boolean);
    for (const f of d) x = f.step(x);
    if (fx.drc) this.leveled += 1;
    return Math.max(-32768, Math.min(32767, x));
  }
}
