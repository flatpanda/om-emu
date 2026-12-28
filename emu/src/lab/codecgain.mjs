// What the sound IC does to the sound on its way out and in (S-WM8946; docs/hle-gaps/4.5.md 4.5.9): the gains its
// registers set, on the WM8962's public scales (the data sheet WM8962B, Rev 4.2; the tables named below), applied to
// the PCM the lab takes from the audio port (src/lab/audiohw.mjs, OutputStage) and to the sound input's samples
// (src/lab/soundin.mjs, inputGain).
//
// The output (outputGain). Each side is a DAC with its digital volume (R10 / R11), then one of two analogue paths:
//   the headphone  on where R26 has the side's PGA on and R69 all four of its stages: the PGA (R2 / R3) and the
//                  secondary PGA (R71)
//   the speaker    on where R26 has the PGA on and R49 the class D output: the PGA (R40 / R41). R51 bit 6 (SPK_MONO)
//                  puts the left side on both outputs
// With both on, the sink takes the headphone; with neither, silence. With R57 bit 9 and one DAC on (R26), that DAC
// plays the two sides' sum with 6 dB off, their average; with two on, stereo. The DACs' mute (R5 bit 3) ramps where R5
// bit 4 (into it) or R6 bit 3 (out of it) says so.
// A-WM8946-3, what is assumed or left out: the part is a customer's variant, so its scales are taken from the public
// parts (I); the DACs' signal goes straight to the PGAs (the mixers' reset values, which no list changes, D); the
// speaker path's equaliser (R335 on) runs between the DACs' volume and the PGA, its bands by the forms of
// src/lab/codecfx.mjs (I), and its DRC (R276 to R280, on by default, D) only with --speaker-drc on (A-WM8946-4); the
// class D stage's boost (R51 bits 2 to 0; the lists write +6 dB) is left out: full scale at the sink is that stage's
// input at full scale, and a PGA above 0 dB may clip there; a volume counts at once, without waiting for a zero
// crossing.
//
// The input (inputGain). Each side is an input PGA (R0 / R1; its mute bit 7) on the pins R37 / R38 select, the boost
// mixer behind it (R32 / R33 bits 5 to 3, on by R31) and an ADC with its digital volume (R21 / R22), powered by R25.
// How loud a sound is at the microphone's pin is not known, so a sound input's level needs a reference: A-SOUNDIN-2, it
// is the level E143 records with its sound recording level (MODE_MIC_LEVEL) at 0, where the built-in microphone's
// registers have MIC_0_DB in all (E146 the same; E147's PGA codes are one lower, so it records 0.75 dB less, X). On the
// microphone jack it is the level recorded with the jack's own recording level (MODE_MIC_LEVEL_LINE_IN) at 0, JACK_0_DB
// in the chip (PGA code 39, no boost, ADC 0 dB, D).
// A-SOUNDIN-1, the jack's stage: in front of the chip the driver puts a pin high for the jack's levels below 0 and low
// from 0 (0x50aaf85f..0x50aaf8f9: IO expander pin 0x02000012 on boards below 6, else GIO 0x01000032, D). The PGA's
// codes step by 4 below 0 (19 to 55 at -10 to -1) and by 1 from 0 (39 to 49), D: levels that go on evenly, as the
// built-in microphone's do, want level 0 to be code 59 with the pin high, so the pin takes 20 codes, 15 dB, off (I,
// docs/hle-gaps/ 4.5.md 4.5.10). The IC recorder's input (no pins selected, R34 = 0x12) has no gain applied: its path
// is not known. Not applied on either: the limiter (R17 to R20: the driver has the ALC in its limiter mode, which only
// takes peaks at the ADC above -1.5 dB of full scale back, D), the wind cut and notch filters, the DRC (R276 to R280,
// on for both, D), the ADC's own; and for the built-in microphones alone the filters of the chip's DSP, which their
// recording list leaves running (R768 = 0x905, R1037 = 2, with the coefficients the driver calls notch and retune; the
// jack's list stops it, D), so that input is not flat on a camera.
//
// The mute's ramp: one step of 0.375 dB every 2 samples, or 32 with R6 bit 2 (I: 255 steps then take 10.6 ms and 170
// ms at 48 kHz, where the data sheet's Table 63 has at most 10.7 and 171, both following the sample rate).
import { SpeakerPath, speakerFx } from './codecfx.mjs';

const DAC_STEP_DB = 0.375, DAC_0DB = 192, RAMP_SAMPLES = [2, 32];
// the pins R37 and R38 select: IN2 the built-in microphone's (the lists "internal_mic", D), IN3 the jack's
// ("general_mic"), none the IC recorder's. The gain at level 0: the microphone's R0 = 0x35, R32 = 0x145, R21 = 0xcd (X,
// E143), the jack's R0 = 0x27, R21 = 0xc0; what the jack's pin takes off when it is high
const INPUT_PINS = { 0x04: 'mic', 0x02: 'jack' }, PIN_BITS = 0x0f, MIC_0_DB = 16.5 + 0 + 4.875, JACK_0_DB = 6, JACK_PIN_DB = 15;
const bit = (v, n) => v >>> n & 1;
const linear = (db) => 10 ** (db / 20);

// a digital volume's code (R10, R11, R21, R22) in dB, or null for its mute: Tables 26, 27, 61 and 62
export const digitalDb = (code) => ((code & 0xff) === 0 ? null : DAC_STEP_DB * ((code & 0xff) - DAC_0DB));
// an output PGA's (R2, R3, R40, R41): Tables 72, 73 and 80
export const outputPgaDb = (code) => ((code & 0x7f) < 0x30 ? null : Math.max(-68, (code & 0x7f) - 0x79));
// an input PGA's (R0, R1): Tables 7 and 8
export const inputPgaDb = (code) => -23.25 + 0.75 * (code & 0x3f);
// R71's field of a side (0 left): Table 80
const secondaryDb = (v, side) => (v >>> (6 - 3 * side) & 7) - 7;
// an input PGA's gain into the boost mixer (R32, R33 bits 5 to 3): Tables 10 and 11
const MIXER_DB = [0, 6, 13, 18, 20, 24, 27, 29];

// the output as the registers stand: {path: 'headphone', 'speaker' or null, mono, muted (the DACs' mute), sides: per
// output side {dac: the DAC it plays, db: the gain after it} or null for silence, dac: the two volume codes, left,
// right: the whole gain in dB, null for silence, the mute left aside, fx: what the speaker's path has in front of the
// DACs (codecfx.mjs), or null}. drc: its DRC too (--speaker-drc on)
export function outputGain({ regs, level }, drc = false) {
  const r = (n) => regs.get(n), power = r(26), classD = r(49), stages = r(69);
  const on = [bit(power, 8), bit(power, 7)];
  const headphone = [0, 1].map((s) => (!bit(power, 6 - s) || (stages >>> (4 - 4 * s) & 0xf) !== 0xf ? undefined
    : { dac: s, pga: bit(power, 1 - s) ? null : outputPgaDb(level.headphone[s]), more: secondaryDb(r(71), s) }));
  const speaker = [0, 1].map((s) => {
    const from = bit(r(51), 6) ? 0 : s;
    return !bit(classD, 6 + s) || !bit(power, 4 - from) ? undefined : { dac: from, pga: bit(classD, 1 - from) ? null : outputPgaDb(level.speaker[from]), more: 0 };
  });
  const path = headphone.some(Boolean) ? 'headphone' : speaker.some(Boolean) ? 'speaker' : null;
  const sides = (path === 'headphone' ? headphone : speaker).map((o) => (!o || o.pga === null || !on[o.dac] ? null : { dac: o.dac, db: o.pga + o.more }));
  const dac = level.dac.map((v) => v & 0xff);
  const [left, right] = sides.map((o) => (o === null || digitalDb(dac[o.dac]) === null ? null : o.db + digitalDb(dac[o.dac])));
  return { path, mono: bit(r(57), 9) === 1 && on[0] !== on[1], muted: bit(r(5), 3) === 1, sides, dac, left, right, fx: path === 'speaker' ? speakerFx({ regs }, drc) : null };
}

// the input as the registers stand: {input: 'mic', 'jack' or null for other pins, sides: per side the gain from the pin
// to the sample in dB, null for silence}
export function inputGain({ regs, level }) {
  const r = (n) => regs.get(n), power = r(25), mixers = r(31);
  const sides = [0, 1].map((s) => {
    const pga = level.input[s], adc = digitalDb(level.adc[s]);
    if (!bit(power, 5 - s) || !bit(power, 3 - s) || !bit(mixers, 1 - s) || bit(mixers, 3 - s) || bit(pga, 7) || adc === null) return null;
    return inputPgaDb(pga) + MIXER_DB[r(32 + s) >>> 3 & 7] + adc;
  });
  const pins = r(37) & PIN_BITS;
  return { input: (pins === (r(38) & PIN_BITS) && INPUT_PINS[pins]) || null, sides };
}
// what a sound input's level gets from the chip and, on the jack, from the stage in front of it, per side in dB (null:
// silence); null where the gain is not known: another input, or the jack with its pin's level not known. jackPin: the
// pin's level, 0 or 1, or null
export function micGain(chip, jackPin = null) {
  const { input, sides } = inputGain(chip);
  if (input === null || (input === 'jack' && jackPin === null)) return null;
  const off = input === 'mic' ? MIC_0_DB : JACK_0_DB + (jackPin ? JACK_PIN_DB : 0);
  return sides.map((db) => (db === null ? null : db - off));
}

// the output over the session's time: the chip's changes with their lab times, applied to the port's slots
export class OutputStage {
  // now(): the lab time in ns; rate(): the sample rate the mute's ramp follows; drc: --speaker-drc on
  constructor(chip, now, rate = () => 48000, drc = false) {
    this.chip = chip; this.now = now; this.rate = rate; this.drc = drc;
    const g = outputGain(chip, drc), to = g.muted ? [0, 0] : g.dac;
    this.changes = [{ t: -Infinity, g, from: to, to, step: 0, rate: 0 }];   // oldest first; the last one stands
    this.speaker = new SpeakerPath(); this.end = null;                    // the speaker's filters, and where the last slot ended
    chip.changed = () => this.note();
  }
  // a DAC's volume code at t, under the change e
  code(e, ch, t) {
    const from = e.from[ch], to = e.to[ch];
    if (e.step === 0 || from === to) return to;
    const n = Math.max(0, Math.floor((t - e.t) * e.rate / 1e9 / e.step));
    return from < to ? Math.min(to, from + n) : Math.max(to, from - n);
  }
  // the chip took a write: a new change, if it is one for the output
  note() {
    const last = this.changes.at(-1), g = outputGain(this.chip, this.drc), t = Math.max(last.t, this.now());
    if (JSON.stringify(g) === JSON.stringify(last.g)) return;
    if (JSON.stringify(g.fx) === JSON.stringify(last.g.fx)) g.fx = last.g.fx;                 // the same words: the filters run on
    const r = (n) => this.chip.regs.get(n), at = [0, 1].map((ch) => this.code(last, ch, t));
    // a ramp under way goes on to a new volume; a volume alone counts at once
    const step = g.muted !== last.g.muted ? (bit(g.muted ? r(5) : r(6), g.muted ? 4 : 3) ? RAMP_SAMPLES[bit(r(6), 2)] : 0)
      : at.some((c, ch) => c !== last.to[ch]) ? last.step : 0;
    const to = g.muted ? [0, 0] : g.dac;
    this.changes.push({ t, g, from: step ? at : to, to, step, rate: this.rate() });
  }
  // the changes no slot from t on needs
  forget(t) { while (this.changes.length > 1 && this.changes[1].t <= t) this.changes.shift(); }
  // a played slot (src/dev/audio.mjs take()) as 16-bit samples with the gains of each sample's own time
  apply({ t_ns, rate, channels, width, bytes }) {
    const frames = bytes.length / (channels * width), out = new Int16Array(frames * 2);
    const sample = width === 2 ? (i) => (bytes[2 * i] | bytes[2 * i + 1] << 8) << 16 >> 16
      : (i) => ((bytes[3 * i] | bytes[3 * i + 1] << 8 | bytes[3 * i + 2] << 16) << 8 >> 8) / 256;
    let k = 0;
    if (this.end === null || Math.abs(t_ns - this.end) > 1e9 / rate) this.speaker.clear();   // a sound's first slot
    this.end = t_ns + frames * 1e9 / rate;
    for (let i = 0; i < frames; i++) {
      const t = t_ns + i * 1e9 / rate;
      while (k + 1 < this.changes.length && this.changes[k + 1].t <= t) k++;
      const e = this.changes[k], L = sample(channels * i), R = sample(channels * i + channels - 1);
      if (e.g.fx) { this.apply_fx(e, t, rate, L, R, out, i); continue; }
      for (let side = 0; side < 2; side++) {
        const o = e.g.sides[side];
        if (o === null) continue;
        const code = this.code(e, o.dac, t);
        if (code === 0) continue;
        const x = e.g.mono ? (L + R) / 2 : o.dac === 0 ? L : R;
        out[2 * i + side] = Math.max(-32768, Math.min(32767, Math.round(x * linear(o.db + digitalDb(code)))));
      }
    }
    return out;
  }
  // a frame through the speaker's path: each DAC that plays once, its volume in front of the filters and the PGA behind
  apply_fx(e, t, rate, L, R, out, i) {
    const from = [null, null];
    for (let side = 0; side < 2; side++) {
      const o = e.g.sides[side];
      if (o === null) continue;
      if (from[o.dac] === null) {
        const code = this.code(e, o.dac, t), x = e.g.mono ? (L + R) / 2 : o.dac === 0 ? L : R;
        from[o.dac] = this.speaker.run(e.g.fx, o.dac, code === 0 ? 0 : x * linear(digitalDb(code)), rate);
      }
      out[2 * i + side] = Math.max(-32768, Math.min(32767, Math.round(from[o.dac] * linear(o.db))));
    }
  }
  status() { const { path, mono, muted, left, right } = this.changes.at(-1).g; return { path, mono, muted, left, right }; }
}
