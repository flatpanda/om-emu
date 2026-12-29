// S-SHUTTERSND: the sound of the mechanical shutter at a release, synthesized. On the camera that sound is the
// mechanism's own (the curtains, the magnets, the charge motor; docs/hle-gaps/7.md section 7), not the firmware's: the
// stock firmware plays nothing at a release and the electronic shutter is silent (I: the patch tool om-c has to add
// both the play call and the sound for one, docs/om1-shutter-spec.md section 7 item 61; the lab's own S2 runs
// S-RELSEQ's stand-in, not the capture path om-c patches, so its trace does not show it). The lab has no
// mechanism, so this stand-in makes the two sounds a listener hears: an open click as the exposure starts (S-RELSEQ's
// START_EXPOSE) and a close click with the charge as it ends (END_EXPOSE, the shutter time in use later: S-SCENE's,
// else 1/125 s). It sounds only where the host plays sound (PlaySession.audio, src/lab/audio.mjs).
//
// Which shutter a release uses is TAKE's own choice (docs/om1-shutter-spec.md section 7 item 61): TAKE_MAIN's Standby
// entry copies the record its Rdy states built from the drive setting into TAKE's context, the byte at +9 into the
// word TAKE's debug dump prints as shutter_mode (E143 0x62a4b0c2: 0x503b0a4b..0x503b0a4e, the dump 0x503bb2a2 with
// the label "shutter_mode" at 0x605c224b, D). The drive (store 3265, a group) sets MODE_ELECTRIC_SHUTTER_ONOFF (759)
// to 1 in its silent records (values 30, 32..35, 39..43; D, the group's records), and with it shutter_mode is 2 and
// TAKE's rs_flg 1, at the other drives 0 (X). So at a release whose Standby ran, shutter_mode 0 is the mechanical
// shutter (both clicks) and 2 the electronic one (no click, I: the mechanism does not move); another value stops the
// session (its shutter is not decoded). Standby runs once a take, not once a frame: from StlTake TAKE_MAIN goes on to
// the next frame of a series without it (docs/hle-gaps/4.6.md 4.6.29), and nothing but Standby writes the word, so a
// capture the still states ask for reads it at every frame. A release without Standby (S-RELSEQ's own, camapp 1 or
// take_still off) keeps the mechanical shutter, as before the decode (unread, counted). The word and the field are read
// by their instructions on each body (shutterModeSite).
//
// The clicks are procedural and deterministic (no audio asset, no host randomness): seeded noise and a low thump
// through a few decaying resonators, under an exponential envelope; the close adds the charge, a short motor whir,
// and a latch. Nothing about them is measured from a camera: they are the lab's choice, made to be short and plausible.
// Worker-safe.
import { A, isUnmapped } from '../fw/model.mjs';
import { runtime } from './hle.mjs';
import { FirmwareError } from './errors.mjs';
import { hex8 as h8 } from '../util/hex.mjs';

export const SHUTTER_RATE = 48000;             // the clicks' rate (frames per second, mono)
export const CLICK_S = { open: 0.030, close: 0.095 };
export const STAND_IN = 'S-SHUTTERSND';

// The parts of a click: [start s, gain, decay time constant s, noise resonators [Hz, bandwidth Hz, weight], thump Hz]
const HITS = {
  open: [[0, 1, 0.0045, [[2400, 500, 1], [4100, 700, 0.7], [6800, 1200, 0.45]], 190]],
  close: [[0, 1, 0.006, [[1800, 400, 1], [3300, 600, 0.8], [5200, 900, 0.5]], 140],
    [0.068, 0.35, 0.0025, [[3000, 800, 1], [6000, 1500, 0.5]], 0]],          // the latch at the charge's end
};
const PEAK = { open: 0.5, close: 0.65 };       // the peak as a fraction of full scale
const WHIR = { from: 0.016, to: 0.066, gain: 0.5, hz: [420, 260], band: [900, 700] };   // the close's charge motor

// xorshift32: the noise, seeded per click so that a click is the same at every run
function noise(seed) {
  let x = seed >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2147483648 - 1; };
}
// a two-pole resonator at f Hz with bandwidth bw Hz, fed sample by sample
function resonator(f, bw, rate) {
  const r = Math.exp(-Math.PI * bw / rate), a1 = 2 * r * Math.cos(2 * Math.PI * f / rate), a2 = -r * r;
  let y1 = 0, y2 = 0;
  return (x) => { const y = x + a1 * y1 + a2 * y2; y2 = y1; y1 = y; return y; };
}

// One click, 'open' or 'close', at rate frames per second: an Int16Array (mono), the same for the same arguments.
export function shutterClick(kind, rate = SHUTTER_RATE) {
  if (!Object.hasOwn(CLICK_S, kind)) throw new RangeError(`shutterClick: kind ${JSON.stringify(kind)}: open or close`);
  if (!Number.isInteger(rate) || rate < 8000 || rate > 192000) throw new RangeError(`shutterClick: rate ${rate} is not 8000..192000`);
  const n = Math.round(CLICK_S[kind] * rate), x = new Float64Array(n);
  const rnd = noise(kind === 'open' ? 0x5eed1 : 0x5eed2);
  for (const [t0, gain, tau, res, thump] of HITS[kind]) {
    const i0 = Math.round(t0 * rate), fs = res.map(([f, bw, w]) => [resonator(f, bw, rate), w]);
    for (let i = i0; i < n; i++) {
      const t = (i - i0) / rate, env = gain * Math.exp(-t / tau) * Math.min(1, t * rate / 8);   // an 8-frame attack
      const e = env * rnd();
      let s = 0;
      for (const [f, w] of fs) s += w * f(e);
      x[i] += s + (thump ? 6 * env * Math.sin(2 * Math.PI * thump * t) : 0);
    }
  }
  if (kind === 'close') {                       // the charge: band-limited noise, amplitude-modulated by the motor
    const i0 = Math.round(WHIR.from * rate), i1 = Math.round(WHIR.to * rate), len = i1 - i0;
    const fs = WHIR.band.map((f) => resonator(f, 300, rate));
    let ph = 0;
    for (let i = i0; i < i1; i++) {
      const u = (i - i0) / len, hz = WHIR.hz[0] + (WHIR.hz[1] - WHIR.hz[0]) * u;
      ph += 2 * Math.PI * hz / rate;
      const env = WHIR.gain * Math.sin(Math.PI * u) ** 2 * (0.6 + 0.4 * Math.sin(ph));
      const e = rnd();
      x[i] += env * fs.reduce((s, f) => s + f(e), 0) * 0.05;
    }
  }
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const fade = Math.round(0.002 * rate), out = new Int16Array(n), k = peak ? PEAK[kind] * 32767 / peak : 0;
  for (let i = 0; i < n; i++) out[i] = Math.round(x[i] * k * Math.min(1, (n - 1 - i) / fade));   // a 2 ms fade to 0
  return out;
}

// TAKE_MAIN's Standby entry (E143 0x503b09dd: `movm [d2,a2],(sp); add -4,sp; mov d1,a1; mov (a1),a2; mov (4,a1),a1`,
// d1 the {packet, record} pair; docs/hle-gaps/4.3a.md, fact take_fills' standby) and, in it, the one copy of the
// record's shutter mode `movbu (F,a1),d0; movbu d0,(WORD)` (0x503b0a4b: F 9, WORD 0x62a4b0c2). The shutter modes it
// holds: 0 the mechanical shutter, 2 the electronic one (header).
export const STANDBY = A(0x503B09DD);
const STANDBY_HEAD = [0xcf, 0xa0, 0xf8, 0xfe, 0xfc, 0xf1, 0xe5, 0xf0, 0x09, 0xf8, 0x25, 0x04];
const STANDBY_SPAN = 0x120;              // Standby's copy of the record ends at 0x503b0af1, 0x114 bytes on (D)
export const SHUTTER_MODES = new Map([[0, 'mechanical'], [2, 'electronic']]);
// {standby, field, word, at} or {why}, read from the body's image view v (u8, u32)
export function shutterModeSite(v) {
  if (isUnmapped(STANDBY)) return { why: "the port does not place TAKE_MAIN's Standby entry (E143 0x503b09dd)" };
  const at = runtime(STANDBY), bad = STANDBY_HEAD.findIndex((b, k) => v.u8(at + k) !== b);
  if (bad >= 0) return { why: `TAKE_MAIN's Standby entry at ${h8(STANDBY)}: byte +${bad} is 0x${v.u8(at + bad).toString(16)}, not 0x${STANDBY_HEAD[bad].toString(16)}` };
  const found = [];
  for (let k = STANDBY_HEAD.length; k + 9 <= STANDBY_SPAN; k++) {
    if (v.u8(at + k) === 0xf8 && v.u8(at + k + 1) === 0x41 && v.u8(at + k + 3) === 0xfc && v.u8(at + k + 4) === 0x82) found.push(k);
  }
  // the copies `movbu (F,a1),d0; movbu d0,(abs32)`: the shutter mode's is the one of field 9 (E143), the only copy of its
  // field; a body whose Standby copies no field 9, or two, is refused
  const nine = found.filter((k) => v.u8(at + k + 2) === 9);
  if (nine.length !== 1) return { why: `TAKE_MAIN's Standby at ${h8(STANDBY)} has ${nine.length} copies of the record's byte +9 into a word (want 1)` };
  const k = nine[0];
  return { standby: STANDBY, field: 9, word: v.u32(at + k + 5) >>> 0, at: (STANDBY + k) >>> 0 };
}

// The stand-in: the clicks of each release to a session's audio output (AudioOut). The clicks are made once per
// process and shared (an event keeps its samples, which nothing writes).
const CLICKS = new Map();
const click = (kind) => { let c = CLICKS.get(kind); if (!c) CLICKS.set(kind, c = shutterClick(kind)); return c; };
// before: called ahead of each click (the session's drain of the native audio port's played slots, audiohw.mjs), so
// that the output's events stay in lab-time order: a click emitted inside a step would otherwise go ahead of the
// firmware's sound played earlier in that step, which the step's end drains (X, 2026-12-05: with TAKE_MAIN's still
// states the open click comes in the step whose end drains S1's AF beep, and the beep's event fell between the clicks)
// mode: null, or {site (shutterModeSite's), read(word): TAKE's shutter mode byte}; attach(lab) then counts Standby's
// runs, and each release whose Standby ran reads the shutter mode at its open (header)
export class ShutterSound {
  constructor(out, before = null, mode = null) {
    this.out = out;
    this.before = before;
    this.mode = mode;
    this.standby = 0;            // TAKE_MAIN's Standby entries seen since the last release (attach)
    this.known = false;          // Standby has run in this session: the word holds the last take's mode
    this.opened = 0;             // open clicks emitted (the player lists S-SHUTTERSND once one was)
    this.closed = 0;
    this.silent = 0;             // releases at the electronic shutter: no click
    this.unread = 0;             // releases without Standby: the mechanical shutter taken, the mode unread
    this.shutter = null;         // the release's shutter, from its open to its close: 'mechanical' or 'electronic'
    this.last_mode = null;       // the shutter mode read at the last release (null where unread)
  }
  // Standby's runs observed on the lab (only where the site was found)
  attach(lab) {
    if (this.mode?.site?.standby === undefined) return;
    lab.observe(this.mode.site.standby, () => { this.standby += 1; this.known = true; }, 'S-SHUTTERSND (TAKE_MAIN Standby)');
  }
  // the exposure starts at lab time t_ns (S-RELSEQ's START_EXPOSE, S-TAKEPIC's capture start); native: TAKE_MAIN's
  // still states asked for this capture, the first of its take or a further frame
  open(t_ns, native = false) {
    let shutter = 'mechanical';
    if ((this.standby > 0 || (native && this.known)) && this.mode?.site?.word !== undefined) {
      const m = this.mode.read(this.mode.site.word);
      this.last_mode = m;
      if (!SHUTTER_MODES.has(m)) throw new FirmwareError(`S-SHUTTERSND: TAKE's shutter mode (${h8(this.mode.site.word)}) is ${m}: not decoded (0 mechanical, 2 electronic)`);
      shutter = SHUTTER_MODES.get(m);
    } else {
      this.last_mode = null;
      this.unread += 1;
    }
    this.standby = 0;
    this.shutter = shutter;
    if (shutter === 'electronic') { this.silent += 1; return; }
    this.emit('open', t_ns); this.opened += 1;
  }
  // it ends at t_ns (END_EXPOSE's due time); silent where the release's shutter is electronic
  close(t_ns) {
    const shutter = this.shutter;
    this.shutter = null;
    if (shutter === 'electronic') return;
    this.emit('close', t_ns); this.closed += 1;
  }
  emit(kind, t_ns) {
    this.before?.();
    this.out.emit({ t_lab_ns: Math.round(t_ns), rate: SHUTTER_RATE, channels: 1, samples: click(kind), source: STAND_IN });
  }
}
