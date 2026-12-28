// S-SOUNDIN: the sound at the camera's sound input (docs/hle-gaps/4.5.md 4.5.6). The lab has no microphone: the audio
// port's RX (src/dev/audio.mjs, A-AUDIO-2) records digital silence unless the sound input gives it a source, a tone of
// its own frequency and level on each channel, as a signal generator on the microphone jack would. Off by default: a
// session without the input records zeros as before.
//   the input   {type: 'sound', source: null} (silence) or {type: 'sound', source: {tone, level}}: tone in Hz and level
//               in dB below full scale of the sine's peak, each a number for both channels or [left, right]; a level
//               null is a silent channel. The session token sound:tone=1000,level=-12 is the same (host/session.mjs)
//   the level   on the built-in microphone is the level of the samples E143 records with its sound recording level
//               (MODE_MIC_LEVEL, 650) at 0: A-SOUNDIN-2. The sound IC's input gains are applied against that point
//               (codecgain.mjs micGain): the setting's -10 to +10 are -30 to +7.5 dB there, a muted input is silent,
//               and what passes full scale is clipped. On the microphone jack it is the level recorded with the jack's
//               own level (MODE_MIC_LEVEL_LINE_IN, 652) at 0, and the setting is -30 to +7.5 dB there too: the driver
//               also switches a stage in front of the chip (0x50aaf8e7, D), 15 dB by its tables (A-SOUNDIN-1). On the
//               IC recorder's input it is the level of the recorded samples whatever the registers have (A-SOUNDIN-1)
//   the time    a sample is the sine at its own lab time (phase 0 at lab time 0), so slots join without a step, and a
//               replay whose input runs some microseconds later records the same samples but for one slot at most
//   the slot    takes the source there is when the slot ends (at most 4 ms after the input), and the gains then
export const TONE_HZ = [20, 20000], LEVEL_DB = [-96, 0];
export const TONE_DEFAULT = 1000, LEVEL_DEFAULT = -20;

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const text = (v) => { const s = JSON.stringify(v); return s === undefined ? String(v) : s.slice(0, 80); };
// one number for both channels, or [left, right]
function pair(name, v, check) {
  const p = Array.isArray(v) ? v : [v, v];
  if (p.length !== 2) throw new RangeError(`sound: ${name} ${text(v)}: one number or [left, right]`);
  for (const x of p) check(x);
  return p;
}
// an input's source as {tone: [left, right], level: [left, right]}, or null for silence; RangeError for another
export function soundSource(source) {
  if (source === null) return null;
  if (typeof source !== 'object' || Array.isArray(source)) throw new RangeError(`sound: source ${text(source)}: null (silence) or {tone, level}`);
  const other = Object.keys(source).filter((k) => k !== 'tone' && k !== 'level');
  if (other.length) throw new RangeError(`sound: ${other.join(', ')}: the fields are tone and level`);
  const { tone = TONE_DEFAULT, level = LEVEL_DEFAULT } = source;
  return {
    tone: pair('tone', tone, (x) => { if (!isNumber(x) || x < TONE_HZ[0] || x > TONE_HZ[1]) throw new RangeError(`sound: tone ${text(x)}: ${TONE_HZ.join('..')} Hz`); }),
    level: pair('level', level, (x) => { if (x !== null && (!isNumber(x) || x < LEVEL_DB[0] || x > LEVEL_DB[1])) throw new RangeError(`sound: level ${text(x)}: ${LEVEL_DB.join('..')} dB of full scale, or null (a silent channel)`); }),
  };
}

// the source on the port: fill() writes a slot's samples (signed, little-endian, left then right)
export class SoundIn {
  // gain(): what the sound IC adds to each side's level in dB (null: silence), or null where that is not known
  constructor(source, gain = () => null) { this.source = soundSource(source); this.gain = gain; this.slots = 0; this.ungained = 0; }
  // chip false: a recording the port's RX does not hear (S-MOVFILE), whose input the lab's sound IC has not opened: the
  // source at its own level, as with the recording level at 0. chip {gain}: such a one with a gain() of its own (camapp.mjs
  // movsound)
  fill(bytes, t0_ns, { rate, channels, bytes: width }, chip = true) {
    if (this.source === null) return;
    const gain = chip === true ? this.gain() : chip ? chip.gain() : null, full = 2 ** (8 * width - 1) - 1, frame = channels * width;
    for (let ch = 0; ch < 2; ch++) {
      const db = this.source.level[ch], hz = this.source.tone[ch];
      if (db === null || gain?.[ch] === null) continue;
      const peak = full * 10 ** ((db + (gain?.[ch] ?? 0)) / 20), turns0 = (hz * (t0_ns / 1e9)) % 1;
      for (let i = 0, at = ch * width; at < bytes.length; i++, at += frame) {
        const v = Math.max(-full - 1, Math.min(full, Math.round(peak * Math.sin(2 * Math.PI * (turns0 + hz * i / rate)))));
        for (let k = 0; k < width; k++) bytes[at + k] = (v >> (8 * k)) & 0xff;
      }
    }
    this.slots += 1;
    if (chip && gain === null) this.ungained += 1;
  }
  report() { return { source: this.source, slots: this.slots }; }
}
