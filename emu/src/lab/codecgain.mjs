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
// speaker path's DRC and equalizer (R276 to R280, R335 to R355) are not run; the class D stage's boost (R51 bits 2 to
// 0; the lists write +6 dB) is left out: full scale at the sink is the class D stage's input at full scale, and a PGA
// above 0 dB may clip there; a volume counts at once, without waiting for a zero crossing.
//
// The input (inputGain). Each side is an input PGA (R0 / R1; its mute bit 7) on the pins R37 / R38 select, the boost
// mixer behind it (R32 / R33 bits 5 to 3, on by R31) and an ADC with its digital volume (R21 / R22), powered by R25.
// How loud a sound is at the microphone's pin is not known, so a sound input's level needs a reference: A-SOUNDIN-2, it
// is the level E143 records with its sound recording level (MODE_MIC_LEVEL) at 0, where the built-in microphone's
// registers have MIC_0_DB in all (E146 the same; E147's PGA codes are one lower, so it records 0.75 dB less, X). Not
// applied: the limiter (R17 to R20: the driver has the ALC in its limiter mode, which only takes peaks at the ADC above
// -1.5 dB of full scale back, D), the wind cut and notch filters, the DRC, and the ADC's own.
//
// The mute's ramp: one step of 0.375 dB every 2 samples, or 32 with R6 bit 2 (I: 255 steps then take 10.6 ms and 170
// ms at 48 kHz, where the data sheet's Table 63 has at most 10.7 and 171, both following the sample rate).
const DAC_STEP_DB = 0.375, DAC_0DB = 192, RAMP_SAMPLES = [2, 32];
// the built-in microphone's pins in R37 and R38, IN2 (the lists "internal_mic", D; the jack's have IN3, "general_mic",
// and the IC recorder's none), and its gain at level 0: R0 = 0x35, R32 = 0x145, R21 = 0xcd (X, E143)
const MIC_PINS = 0x04, PIN_BITS = 0x0f, MIC_0_DB = 16.5 + 0 + 4.875;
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
// right: the whole gain in dB, null for silence, the mute left aside}
export function outputGain({ regs, level }) {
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
  return { path, mono: bit(r(57), 9) === 1 && on[0] !== on[1], muted: bit(r(5), 3) === 1, sides, dac, left, right };
}

// the input as the registers stand: {mic: the built-in microphone's pins are selected, sides: per side the gain from
// the pin to the sample in dB, null for silence}
export function inputGain({ regs, level }) {
  const r = (n) => regs.get(n), power = r(25), mixers = r(31);
  const sides = [0, 1].map((s) => {
    const pga = level.input[s], adc = digitalDb(level.adc[s]);
    if (!bit(power, 5 - s) || !bit(power, 3 - s) || !bit(mixers, 1 - s) || bit(mixers, 3 - s) || bit(pga, 7) || adc === null) return null;
    return inputPgaDb(pga) + MIXER_DB[r(32 + s) >>> 3 & 7] + adc;
  });
  return { mic: (r(37) & PIN_BITS) === MIC_PINS && (r(38) & PIN_BITS) === MIC_PINS, sides };
}
// what a sound input's level gets from the chip, per side in dB (null: silence), or null where it is another input than
// the built-in microphone: the gain of the stage in front of the chip is not known there (A-SOUNDIN-1)
export function micGain(chip) {
  const g = inputGain(chip);
  return g.mic ? g.sides.map((db) => (db === null ? null : db - MIC_0_DB)) : null;
}

// the output over the session's time: the chip's changes with their lab times, applied to the port's slots
export class OutputStage {
  // now(): the lab time in ns; rate(): the sample rate the mute's ramp follows
  constructor(chip, now, rate = () => 48000) {
    this.chip = chip; this.now = now; this.rate = rate;
    const g = outputGain(chip), to = g.muted ? [0, 0] : g.dac;
    this.changes = [{ t: -Infinity, g, from: to, to, step: 0, rate: 0 }];   // oldest first; the last one stands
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
    const last = this.changes.at(-1), g = outputGain(this.chip), t = Math.max(last.t, this.now());
    if (JSON.stringify(g) === JSON.stringify(last.g)) return;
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
    for (let i = 0; i < frames; i++) {
      const t = t_ns + i * 1e9 / rate;
      while (k + 1 < this.changes.length && this.changes[k + 1].t <= t) k++;
      const e = this.changes[k], L = sample(channels * i), R = sample(channels * i + channels - 1);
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
  status() { const { path, mono, muted, left, right } = this.changes.at(-1).g; return { path, mono, muted, left, right }; }
}
