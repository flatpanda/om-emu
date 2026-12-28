// A sound memo recorded from playback (H-RECSOUND, src/lab/rec.mjs; A-SCA-1, src/dev/audio.mjs; docs/hle-gaps/4.5.md
// 4.5.7):
//   soundMemoSession  (firmware; the process's model, E143, E146 and E147) with S-SOUNDIN's 1 kHz at -12 dB at the
//                  sound input: S2, PLAY, OK (the wizard), its fifth entry (the microphone), Start. Start comes back
//                  with REC_MAIN and REC_SOUND waiting, the port's RX running and no H-YIELDREST error; the screen's
//                  counter runs; OK stops and the .WAV is beside the picture, read back by the independent reader
//                  (refs/volume.mjs): its header's format and sizes, as long as the recording by lab time, and after
//                  its first 0.2 s (silent, the firmware's) one sine without a break, each sample within 2 steps of
//                  the fit. The status lists H-RECSOUND and A-SCA-1, whose copies carried every byte after the silent
//                  start; the card is at rest. Then a second picture and a memo of it stopped by MENU, and two more
//                  with MODE_MIC_LEVEL at -10 and +10: the recorded sine follows the sound IC's input gains, -30 and
//                  +7.5 dB from the level 0's (A-SOUNDIN-2, src/lab/codecgain.mjs micGain); then three with a plug in
//                  the microphone jack at its own level -1, 0 and +10 (A-SOUNDIN-1; docs/hle-gaps/4.5.md 4.5.10). On
//                  E143 also
//                  with MODE_AUDIO_QUALITY at 1 (96 kHz 24-bit)
//   Controls (E143): S-MODACK answering the request, as before, ends at Start in H-YIELDREST's error; a session
//                  without the audio hardware is refused at Start by name
//   soundPlaySession  (firmware; the same three bodies; docs/hle-gaps/4.5.md 4.5.8) the memo played back: the picture
//                  shown again plays its .WAV by itself, PLAY_SOUND taking one request of kind 1. The whole file's
//                  samples leave the audio port unchanged and the sink has them with the sound IC's gains (the
//                  registers' sum in dB, src/lab/codecgain.mjs): on the speaker, with the equaliser's gain at the
//                  tone by its words (src/lab/codecfx.mjs; E147's changes nothing), and with a headphone at
//                  MODE_HEADPHONE_LEVEL 2 and 8, 13.5 dB apart; with the chip's mute set by the test the port plays
//                  on and the sink is silent. The flag's pattern gives progress (8) every
//                  500 ms, then the end (1), the player is closed with command 73 and the port is idle. MENU while it
//                  plays stops it (pattern 2, no fade), and the stop with 1000 ms fades it out: the last second falls
//                  steadily to silence; each ends by pattern 1 and closes the player. S-WM8946's log at the TX starts:
//                  the speaker's and the headphone's volume registers, setting MODE_HEADPHONE_LEVEL in 0x0a, and the
//                  mute off only while the sound plays. On E143 also at 96 kHz 24-bit
//                  Once more with --speaker-drc on (4.5.10): the memo as the sound IC's DRC levels it
//   Controls (E143): --speaker-drc on without the audio hardware is refused; TX enable read back as written (the port before A-AUDIO-3): no pattern 1, PLAY_SOUND never done
//   node emu/test/test_soundmemo.mjs [memo | play]     (both by default; OM_EMU_MODEL=E146 or E147 for the others)
import { fileURLToPath } from 'node:url';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';

export const SOUNDMEMO_BODIES = ['E143', 'E146', 'E147'];
const TONE = 1000, LEVEL = -12, QUIET_S = 0.2, WAITS = ['REC_MAIN', 'REC_SOUND'];
// PLAY_SOUND's addresses (D; src/lab/playmod.mjs): play_sound_start, its flag's pattern in hand (at sp+24), a stop's
// command 70 with its fade, command 73's return, the stop, and the word of the fade
const PLAY_SOUND_AT = {
  E143: [0x518BEA2C, 0x518BEC9D, 0x518BED3D, 0x518BED9A, 0x518BE87B, 0x62CE0818],
  E146: [0x518CD43C, 0x518CD6AD, 0x518CD74D, 0x518CD7AA, 0x518CD28B, 0x62D3BAF8],
  E147: [0x518D5321, 0x518D5592, 0x518D5632, 0x518D568F, 0x518D5170, 0x62D3A424],
};
// what the built-in microphone's level 0 records against A-SOUNDIN-2's reference: E147's input PGA codes are one lower
const MIC_0 = MODEL === 'E147' ? -0.75 : 0;
const TIME_QUERY = 0x39000903;              // the movie time query's warning, logged with a card at any time (4.1.4)

// a RIFF WAVE file's chunks: {format, channels, rate, align, bits, data}; throws where they do not fit the file
export function readWav(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length), id = (p) => String.fromCharCode(...b.subarray(p, p + 4)), out = {};
  if (id(0) !== 'RIFF' || id(8) !== 'WAVE' || v.getUint32(4, true) !== b.length - 8) throw new Error(`not a RIFF WAVE file of its size: ${id(0)} ${v.getUint32(4, true)} ${id(8)} in ${b.length} bytes`);
  for (let p = 12; p < b.length;) {
    const n = v.getUint32(p + 4, true), at = p + 8;
    if (at + n > b.length) throw new Error(`chunk ${id(p)} of ${n} bytes at ${p} passes the file's end`);
    if (id(p) === 'fmt ') Object.assign(out, { format: v.getUint16(at, true), channels: v.getUint16(at + 2, true), rate: v.getUint32(at + 4, true), align: v.getUint16(at + 12, true), bits: v.getUint16(at + 14, true) });
    if (id(p) === 'data') out.data = b.subarray(at, at + n);
    p = at + n + (n & 1);
  }
  return out;
}
// channel c's samples as integers
export function samples(w, c) {
  const n = w.bits / 8, out = new Float64Array(Math.floor(w.data.length / w.align));
  for (let i = 0; i < out.length; i++) { let x = 0; for (let k = 0; k < n; k++) x |= w.data[i * w.align + c * n + k] << (8 * k); out[i] = x << (32 - w.bits) >> (32 - w.bits); }
  return out;
}
// the sine of `hz` fitted to x from sample `from` over whole periods: its peak, and a sample's largest distance from it
export function sineFit(x, from, rate, hz) {
  const w = 2 * Math.PI * hz / rate, n = Math.floor((x.length - from) * hz / rate) * rate / hz;
  let s = 0, c = 0, off = 0;
  for (let i = 0; i < n; i++) { s += x[from + i] * Math.sin(w * i); c += x[from + i] * Math.cos(w * i); }
  s *= 2 / n; c *= 2 / n;
  for (let i = from; i < x.length; i++) off = Math.max(off, Math.abs(x[i] - s * Math.sin(w * (i - from)) - c * Math.cos(w * (i - from))));
  return { peak: Math.hypot(s, c), off };
}

// the level on the pin of the jack's stage (D, 0x50aaf8d3..0x50aaf8e7): 0x02000012, the body expander's 18, on a board
// below 6, as the lab's E143 and E146 are; on E147 always 0x01000032, a GIO output the lab has no device for, so there
// the level the driver's last call of the pin function 0x50a62de8 gave it
const JACK_GIO = MODEL === 'E147' ? { set: 0x50A62DE8, pin: 0x01000032 } : null;

export async function soundMemoSession() {
  const { settingNames } = await import('../host/setnames.mjs');
  const { loadImage, loadBlock, loadNand, createHash, scpuEnv } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, ...scpuEnv(), wallClock: () => performance.now() / 1000 };
  // a session with a picture taken and shown: {pl, s, send, wait, press, files, start}
  const open = (more = {}) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...more }, env);
    pl.open_session();
    const s = pl.session;
    const send = (inp) => { pl.submit(inp); pl.tick(); if (pl.input_error || pl.phase !== 'running') throw new Error(`${JSON.stringify(inp)}: ${pl.input_error ?? pl.error?.message}`); };
    const wait = (ms) => send({ type: 'token', token: `WAIT:${ms}` });
    const press = (k) => { send({ type: 'key', id: k, action: 'down' }); wait(150); send({ type: 'key', id: k, action: 'up' }); wait(600); };
    const files = () => {
      const v = openVolume((lba, n) => s.storage.card.read(lba, n)), dcim = v.find('DCIM'), dir = dcim && v.list(dcim).find((e) => e.dir && /^1\d\d/.test(e.name));
      return new Map((dir ? v.list(dir) : []).filter((e) => !e.dir).map((e) => [e.name, v.data(e)]));
    };
    const shoot = () => { press('s2'); wait(600); press('play'); wait(600); };
    const start = () => { press('ok'); for (let i = 0; i < 4; i++) press('down'); press('ok'); wait(300); press('down'); press('ok'); };
    return { pl, s, send, wait, press, files, shoot, start };
  };
  for (const hires of ON_LAB_MODEL ? [false, true] : [false]) {
    const tag = hires ? '96 kHz 24-bit' : '48 kHz 16-bit', rate = hires ? 96000 : 48000, bits = hires ? 24 : 16;
    let x = null;
    try {
      x = open();
      const { pl, s, send, wait, press, files, shoot, start } = x, port = s.audio_hw.port, rec = s.storage.rec;
      if (hires) send({ type: 'token', token: `SET:${settingNames(MODEL).id('MODE_AUDIO_QUALITY')}=1` });
      send({ type: 'sound', source: { tone: TONE, level: LEVEL } });
      shoot();
      ok(rec.sound_tids.length === 0 && !pl.stand_ins_in_use().includes('H-RECSOUND') && files().size === 1, `${tag}: a picture starts neither ${WAITS.join(' nor ')}: ${[...files().keys()]}`);
      start();
      ok(rec.sound_tids.length === 2 && port.status().rx?.running === true, `${tag}: Start comes back with ${WAITS.join(' and ')} started and the port recording: ${rec.sound_tids}, ${JSON.stringify(port.status().rx)}`);
      const sha = () => createHash('sha256').update(Uint32Array.from(s.frame()[2])).digest('hex'), f0 = sha();
      wait(1500);
      ok(sha() !== f0, `${tag}: the screen's counter runs`);
      press('ok'); wait(1500);
      const rx = port.status().rx, got = files(), wav = [...got].find(([n]) => /^P\d{7}\.WAV$/.test(n));
      ok(rx.running === false && rx.overruns === 0 && rx.late === 0, `${tag}: OK stops the recording, no slot lost: ${JSON.stringify(rx)}`);
      ok(got.size === 2 && wav && got.has(wav[0].replace('.WAV', '.JPG')), `${tag}: the .WAV is beside the picture: ${[...got.keys()]}`);
      const w = readWav(wav[1]), sec = w.data.length / w.align / rate;
      ok(w.format === 1 && w.channels === 2 && w.rate === rate && w.bits === bits && w.align === bits / 4, `${tag}: its format ${w.format}, ${w.channels} channels, ${w.rate} Hz, ${w.bits} bits`);
      ok(sec > 2 && Math.abs(sec - rx.bytes / w.align / rate) < 0.1, `${tag}: ${sec} s of sound for ${rx.bytes / w.align / rate} s recorded`);
      for (const c of [0, 1]) {
        const d = samples(w, c), q = Math.round(QUIET_S * rate), fit = sineFit(d, q, rate, TONE), want = 10 ** ((LEVEL + MIC_0) / 20) * 2 ** (bits - 1);
        ok(d.subarray(0, q).every((v) => v === 0) && Math.abs(fit.peak / want - 1) < 0.01 && fit.off < (hires ? 4 : 2), `${tag}: channel ${c} is silent for ${QUIET_S} s, then one sine at ${LEVEL + MIC_0} dB: peak ${fit.peak} (${want}), a sample ${fit.off} off at most`);
      }
      const used = pl.stand_ins_in_use(), sca = port.status().sca;
      // (E143's driver copies the silent start through the SCA as well, E146's does not: 595 runs against 546, X)
      ok(used.includes('H-RECSOUND') && used.includes('A-SCA-1') && sca.bytes >= w.data.length - QUIET_S * rate * w.align, `${tag}: H-RECSOUND and A-SCA-1 are listed, the SCA copied ${sca?.bytes} bytes (${w.data.length} in the file)`);
      ok(s.storage.settled() && rec.sound_tids.every((t) => rec.waiting(t)), `${tag}: the card is at rest, ${WAITS.join(' and ')} waiting`);
      if (!hires) {
        press('play'); shoot(); start(); wait(500); press('menu'); wait(1500);
        const all = files(), two = [...all.keys()].sort();
        ok(two.length === 4 && two.filter((n) => n.endsWith('.WAV')).length === 2 && rec.sound_tids.length === 2, `${tag}: a second picture after the memo and its memo, stopped by MENU: ${two}`);
        const w2 = readWav([...all].filter(([n]) => n.endsWith('.WAV')).sort()[1][1]);
        ok(sineFit(samples(w2, 0), Math.round(QUIET_S * rate), rate, TONE).off < 2, `${tag}: the second memo holds the sine too (${w2.data.length} bytes)`);
        // the camera's recording level, written through its setting: 246 is -10
        const mic = settingNames(MODEL).id('MODE_MIC_LEVEL'), levels = [];
        for (const [v, db] of [[246, -30], [10, 7.5]]) {
          const had = new Set(files().keys());
          send({ type: 'token', token: `SET:${mic}=${v}` });
          press('play'); shoot(); start(); wait(500); press('menu'); wait(1500);
          const name = [...files().keys()].find((n) => n.endsWith('.WAV') && !had.has(n)), w3 = name && readWav(files().get(name)), r = s.audio_hw.codec.chip.regs;
          levels.push({ v, db, name, R0: r.get(0), R1: r.get(1), heard: w3 ? [0, 1].map((c) => 20 * Math.log10(sineFit(samples(w3, c), Math.round(QUIET_S * rate), rate, TONE).peak / 2 ** (bits - 1))) : null });
        }
        ok(levels.every((l) => l.heard?.every((h) => Math.abs(h - LEVEL - MIC_0 - l.db) < 0.1)) && levels[0].R0 < levels[1].R0, `${tag}: with MODE_MIC_LEVEL at -10 and +10 the memo has the sine at ${LEVEL + MIC_0 - 30} and ${LEVEL + MIC_0 + 7.5} dB: ${JSON.stringify(levels)}`);
        const inUse = pl.stand_ins_in_use();
        ok(inUse.includes('A-SOUNDIN-2') && !inUse.includes('A-SOUNDIN-1'), `${tag}: A-SOUNDIN-2 is listed, A-SOUNDIN-1 is not: ${inUse.filter((u) => /SOUNDIN/.test(u))}`);
        // a plug in the microphone jack, its own level (A-SOUNDIN-1; 4.5.10): -1 and 0 are 3 dB apart though the PGA
        // has 12 dB more at -1, where the driver's pin is high. The pin's level by the driver's byte is the one on the
        // pin: the body expander's 18 (E143, E146) or GIO 50 (E147). After a recording the microphones' power R25 is
        // 0xc0
        const line = settingNames(MODEL).id('MODE_MIC_LEVEL_LINE_IN'), at = [], hw = s.audio_hw;
        let given = null;
        if (JACK_GIO) s.lab.observe(JACK_GIO.set, (l, r) => { if (r.d0 >>> 0 === JACK_GIO.pin) given = r.d1 & 0xff; }, 'obs-soundmemo-jackpin');
        const jackPin = () => (JACK_GIO ? given : s.ioexp_task.chip.port_data(2) >> 2 & 1);
        send({ type: 'switch', id: 'fw_1712', value: 0 });
        for (const [v, db] of [[255, -3], [0, 0], [10, 7.5]]) {
          const had = new Set(files().keys());
          send({ type: 'token', token: `SET:${line}=${v}` });
          press('play'); shoot(); start(); wait(500);
          const pin = [hw.jack_pin(), jackPin()], pins = hw.codec.chip.regs.get(37) & 15, r0 = hw.codec.chip.regs.get(0) & 63;
          press('menu'); wait(1500);
          const name = [...files().keys()].find((n) => n.endsWith('.WAV') && !had.has(n)), w4 = name && readWav(files().get(name));
          at.push({ v, db, name, pin, pins, r0, r25: hw.codec.chip.regs.get(25), heard: w4 ? [0, 1].map((c) => 20 * Math.log10(sineFit(samples(w4, c), Math.round(QUIET_S * rate), rate, TONE).peak / 2 ** (bits - 1))) : null });
        }
        send({ type: 'switch', id: 'fw_1712', value: 1 });
        ok(at.every((l) => l.pins === 2 && l.heard?.every((h) => Math.abs(h - LEVEL - l.db) < 0.1)), `${tag}: from the jack with its level at -1, 0 and +10 the memo has the sine at ${LEVEL} dB less 3, 0 and +7.5: ${JSON.stringify(at)}`);
        ok(at.map((l) => l.pin.join()).join(' ') === '1,1 0,0 0,0' && at[0].r0 - at[1].r0 === 16, `${tag}: the driver's byte of the jack's stage is what is on its pin, high at -1 alone, where the PGA has 16 codes more: ${JSON.stringify(at.map((l) => [l.pin, l.r0]))}`);
        ok(at.every((l) => l.r25 === 0xc0), `${tag}: the recording's end leaves the microphones' power at 0xc0: ${at.map((l) => l.r25.toString(16))}`);
        ok(pl.stand_ins_in_use().includes('A-SOUNDIN-1'), `${tag}: A-SOUNDIN-1 is listed`);
      }
    } catch (e) { checks++; bad.push(`${MODEL}, ${tag}: ${e.message.slice(0, 600)}`); }
    x?.pl.close_session();
  }
  if (ON_LAB_MODEL) {
    for (const [tag, more, patch, want] of [
      ['S-MODACK answering the request', {}, (s) => { s.camapp.rec_sound = () => false; }, /H-YIELDREST: the camera application's event task\(s\) \[\d+\] still yield/],
      ['without the audio hardware', { audio: 'off' }, () => {}, /H-RECSOUND: the application asks REC_MAIN for a sound memo \(command 25\): this session has no audio hardware/]]) {
      let x = null, why = null;
      try { x = open(more); patch(x.s); x.shoot(); try { x.start(); } catch (e) { why = e.message; } } catch (e) { why = `before Start: ${e.message}`; }
      ok(want.test(why ?? '') && !/^before/.test(why ?? ''), `control, ${tag}: Start ends in ${why?.slice(0, 300)}`);
      x?.pl.close_session();
    }
  }
  return { bad, checks };
}

// the equaliser's gain in dB at a frequency by its 21 words from R335 on: the response of src/lab/codecfx.mjs's forms
// as a product of complex numbers, no filter run
function eqResponse([on, g1, g2, ...w], hz, rate) {
  if (!(on & 1)) return 0;
  const th = 2 * Math.PI * hz / rate, z = (n) => [Math.cos(n * th), -Math.sin(n * th)], s = (v) => v << 16 >> 16;
  const codes = [g1 >>> 11, g1 >>> 6, g1 >>> 1, g2 >>> 11, g2 >>> 6].map((c) => (c & 31) - 12);
  return codes.reduce((sum, db, k) => {
    const peak = k % 4 !== 0, [a, b, ...more] = w.splice(0, peak ? 4 : 3), [c, pg] = peak ? more : [b, ...more], n = (10 ** (db / 20) - 1) * s(c) / 1024 * pg / 32768;
    const last = z(peak ? 2 : 1), sign = k === 0 ? 1 : -1, num = [1 + sign * last[0], sign * last[1]];
    const den = [1 - s(a) / 4096 * z(1)[0] - (peak ? s(b) / 4096 * z(2)[0] : 0), -s(a) / 4096 * z(1)[1] - (peak ? s(b) / 4096 * z(2)[1] : 0)], d = den[0] ** 2 + den[1] ** 2;
    const re = 1 + n * (num[0] * den[0] + num[1] * den[1]) / d, im = n * (num[1] * den[0] - num[0] * den[1]) / d;
    return sum + 20 * Math.log10(Math.hypot(re, im));
  }, 0);
}

export async function soundPlaySession() {
  const { settingNames } = await import('../host/setnames.mjs');
  const { loadImage, loadBlock, loadNand, createHash, scpuEnv } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { MUTE_REG, MUTE_BIT } = await import('../src/lab/wm8946.mjs');
  const { digitalDb, outputPgaDb } = await import('../src/lab/codecgain.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, ...scpuEnv(), wallClock: () => performance.now() / 1000 };
  const [START, PATTERN, STOP70, CLOSE73, STOP, FADE] = PLAY_SOUND_AT[MODEL];
  // a session with a picture and its memo of about `ms`, the still view shown, then PLAY: the memo plays
  const open = (ms, hires, more = {}) => {
    const sink = [];                       // the native sound's events, behind the sound IC's gains
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...more },
      { ...env, onAudio: (e) => sink.push(...e.filter((x) => x.source === 'native')) });
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, port = s.audio_hw.port;
    const send = (inp) => { pl.submit(inp); pl.tick(); if (pl.input_error || pl.phase !== 'running') throw new Error(`${JSON.stringify(inp)}: ${pl.input_error ?? pl.error?.message}`); };
    const wait = (n) => send({ type: 'token', token: `WAIT:${n}` });
    const press = (k) => { send({ type: 'key', id: k, action: 'down' }); wait(150); send({ type: 'key', id: k, action: 'up' }); wait(600); };
    if (hires) send({ type: 'token', token: `SET:${settingNames(MODEL).id('MODE_AUDIO_QUALITY')}=1` });
    send({ type: 'sound', source: { tone: TONE, level: LEVEL } });
    press('s2'); wait(600); press('play'); wait(600);
    press('ok'); for (let i = 0; i < 4; i++) press('down'); press('ok'); wait(300); press('down'); press('ok');
    wait(ms); press('ok'); wait(1500); press('menu'); wait(600); press('s1'); wait(800);
    const v = openVolume((lba, n) => s.storage.card.read(lba, n)), dir = v.list(v.find('DCIM')).find((e) => e.dir && /^1\d\d/.test(e.name));
    const wav = readWav(v.data(v.list(dir).find((e) => /\.WAV$/.test(e.name))));
    let log = [];
    const watch = (a, fn, name) => lab.observe(a, fn, `obs-soundplay-${name}`);
    watch(START, (l, r) => log.push(['start', ...[4, 16].map((o) => sim.u32((r.a0 >>> 0) + o) & 0xffff)]), 'start');
    watch(PATTERN, (l, r) => log.push(['flag', sim.u32((r.sp >>> 0) + 24) & 15]), 'pattern');
    watch(STOP70, () => log.push(['stop', sim.u32(FADE)]), 'stop');
    watch(CLOSE73, () => log.push(['close', port.status().running]), 'close');
    // R335 on at the last start of the port: the equaliser's words
    const chip = s.audio_hw.codec.chip, tap = port.startTap, eq = [];
    port.startTap = (t) => { eq.splice(0, eq.length, ...Array.from({ length: 21 }, (_, i) => chip.regs.get(335 + i))); tap(t); };
    // the slots played since the last call, as one array of 16-bit samples (the upper 16 bits of 24)
    const played = [], take = port.take.bind(port);
    port.take = () => { const b = take(); played.push(...b); return b; };
    const heard = () => {
      const out = [];
      for (const b of played.splice(0)) for (let i = 0; i < b.bytes.length; i += b.width) out.push((b.bytes[i + b.width - 2] | b.bytes[i + b.width - 1] << 8) << 16 >> 16);
      return out;
    };
    // the sink's left samples since the last call: how many, and the tone's level in dB in the last 0.1 s that sound
    const out = () => {
      pl.publish_audio();
      const x = sink.splice(0).flatMap((e) => [...e.samples].filter((_, i) => i % 2 === 0)), end = x.findLastIndex((v) => v !== 0) + 1, n = wav.rate / 10;
      return { all: x.length, db: end < n ? null : 20 * Math.log10(sineFit(x.slice(end - n, end), 0, wav.rate, TONE).peak / 32768) };
    };
    return { pl, s, lab, port, send, wait, press, wav, eq, heard, out, idle: () => !port.status().running && port.playing === null, seen: () => { const l = log; log = []; return l; } };
  };
  const flags = (l) => l.filter(([k]) => k === 'flag').map(([, f]) => f);
  const want16 = (w) => { const n = w.bits / 8, out = new Int16Array(w.data.length / n); for (let i = 0; i < out.length; i++) out[i] = w.data[i * n + n - 2] | w.data[i * n + n - 1] << 8; return out; };
  // the file's samples in what was heard, from its first loud one (a key's beep or the silent start may come before)
  const holds = (got, want) => { const a = got.length - want.length; for (let o = Math.max(0, a); o >= 0; o--) { let i = 0; while (i < want.length && got[o + i] === want[i]) i++; if (i === want.length) return o; } return -1; };
  for (const hires of ON_LAB_MODEL ? [false, true] : [false]) {
    const tag = hires ? '96 kHz 24-bit' : '48 kHz 16-bit';
    let x = null;
    try {
      x = open(2500, hires);
      const { s, lab, wait, press, wav, heard, idle, seen } = x, e0 = lab.kernel.errors.length;
      const sec = wav.data.length / wav.align / wav.rate;
      heard(); x.out();
      press('play'); wait(sec * 1000 + 400);
      const l = seen(), f = flags(l), got = heard(), sink = x.out(), want = want16(wav);
      ok(l[0]?.join() === 'start,1,500' && l.filter(([k]) => k === 'start').length === 1, `${tag}: PLAY of a picture with a memo gives PLAY_SOUND one request of kind 1, progress every 500 ms: ${JSON.stringify(l)}`);
      const n8 = f.filter((v) => v === 8).length;
      ok(f.filter((v) => v & 1).length === 1 && f.at(-1) & 1 && !f.some((v) => v & 6) && Math.abs(n8 - sec / 0.5) <= 1.5, `${tag}: progress ${n8} times in ${sec} s, then the end once: ${f}`);
      ok(l.at(-1)?.join() === 'close,false' && idle(), `${tag}: the player is closed after the end, the port idle: ${JSON.stringify(x.port.status())}`);
      ok(holds(got, want) >= 0, `${tag}: the file's ${want.length} samples leave the port unchanged, in ${got.length}`);
      const quiet = s.audio_hw.codec.chip.starts.at(-1), gain = digitalDb(quiet.volume['0x0a']) + outputPgaDb(quiet.volume['0x28']);
      const eq = eqResponse(x.eq, TONE, wav.rate);
      ok(sink.db !== null && Math.abs(sink.db - LEVEL - MIC_0 - gain - eq) < 0.1, `${tag}: on the speaker the sink has the memo with the registers' ${gain} dB and the equaliser's ${eq}: ${JSON.stringify(sink)}`);
      ok((x.eq[0] & 1) === 1 && (MODEL === 'E147' ? eq === 0 : eq < -1), `${tag}: the driver has the equaliser on for the speaker, E147's with every gain 0: ${eq} dB at ${TONE} Hz, R335 ${x.eq[0]}`);
      ok(quiet?.mute === true && ['0x0a', '0x28'].every((r) => quiet.volume[r] > 0) && quiet.volume['0x47'] === 0, `${tag}: the sound IC's registers at the start, on the speaker, the mute still on: ${JSON.stringify(quiet)}`);
      ok(x.pl.stand_ins_in_use().includes('A-AUDIO-3') && !x.pl.stand_ins_in_use().includes('A-WM8946-4'), `${tag}: A-AUDIO-3 is listed, and without --speaker-drc on A-WM8946-4 is not`);
      if (!hires) {
        // shown again and MENU while it plays: the application's own stop, without a fade
        press('play'); press('play'); wait(300); seen();
        const run = x.port.status().running, mute = () => s.audio_hw.codec.chip.regs.get(MUTE_REG) & MUTE_BIT, open5 = mute(); press('menu'); wait(300);
        const m = seen(), mf = flags(m);
        ok(run && m.some((e) => e.join() === 'stop,0') && mf.some((v) => v & 2) && mf.at(-1) & 1 && m.at(-1)[0] === 'close' && idle(), `${tag}: MENU stops the sound, then its end and the close: playing ${run}, ${JSON.stringify(m)}`);
        ok(open5 === 0 && mute() !== 0, `${tag}: the sound IC's mute is off while the sound plays (${open5}) and on after it (${mute()})`);
        // a headphone plugged in: 0x28 is 0 and 0x47 is not, and MODE_HEADPHONE_LEVEL decides 0x0a
        const level = settingNames(MODEL).id('MODE_HEADPHONE_LEVEL'), at = [], loud = [];
        x.send({ type: 'switch', id: 'fw_1711', value: 0 });
        for (const v of [2, 8]) {
          x.send({ type: 'token', token: `SET:${level}=${v}` });
          press('menu'); press('s1'); wait(600); x.out(); heard(); press('play'); wait(600);
          const o = x.out();
          at.push({ ...s.audio_hw.codec.chip.starts.at(-1), eq: x.eq[0] & 1 });
          loud.push({ v, ...o, port: heard().some((p) => p !== 0), ...s.audio_hw.status().output });
          if (v === 8) { s.audio_hw.codec.chip.transfer(Uint8Array.of(0, MUTE_REG, 0, 0x18), 0); wait(50); x.out(); heard(); wait(200); loud.push({ ...x.out(), port: heard().some((p) => p !== 0), ...s.audio_hw.status().output }); }
          press('menu'); wait(300);
        }
        x.send({ type: 'switch', id: 'fw_1711', value: 1 });
        // at the sink: the memo's own level with the registers' gain, 13.5 dB apart, and nothing at 0
        ok(loud.slice(0, 2).every((e) => e.path === 'headphone' && !e.mono && Math.abs(e.db - LEVEL - MIC_0 - e.left) < 0.1) && Math.abs(loud[1].db - loud[0].db - 13.5) < 0.1, `${tag}: at the sink the levels 2 and 8 are 13.5 dB apart: ${JSON.stringify(loud)}`);
        ok(loud[2].db === null && loud[2].all > 0 && loud[2].port && loud[2].muted, `${tag}: muted, the port plays and the sink is silent: ${JSON.stringify(loud[2])}`);
        ok(at.every((e) => e.eq === 0 && e.volume['0x28'] === 0 && e.volume['0x47'] > 0) && at[0].volume['0x0a'] < at[1].volume['0x0a'], `${tag}: with a headphone, the level at 2 and 8: ${JSON.stringify(at)}`);
        // the stop with the application's 1000 ms (0x50c0cfb9)
        press('menu'); press('s1'); wait(600); seen(); press('play'); wait(200); heard();
        const t0 = x.port.stats.slots;
        lab.call(STOP, { d0: 1000 }, null, null, 2000000); s.settle('the stop with a fade'); wait(1600);
        const c = seen(), cf = flags(c), tail = heard(), took = x.port.stats.slots - t0;
        ok(c.some((e) => e.join() === 'stop,1000') && cf.some((v) => v & 2) && cf.at(-1) & 1 && c.at(-1)[0] === 'close' && idle(), `${tag}: a stop with 1000 ms, then the end and the close: ${JSON.stringify(c)}`);
        const peaks = []; for (let i = 0; i < tail.length; i += 9600) peaks.push(tail.slice(i, i + 9600).reduce((a, v) => Math.max(a, Math.abs(v)), 0));
        ok(took >= 240 && took <= 290 && peaks[0] > 0 && peaks.slice(3).every((p, i) => p <= peaks[i + 2]) && Math.max(...tail.slice(-384).map(Math.abs)) < peaks[0] / 20, `${tag}: it fades to silence in ${took} periods of 4 ms: the peaks of each 100 ms ${peaks}`);
      }
      const logs = lab.kernel.errors.slice(e0).filter(([c]) => c >>> 0 !== TIME_QUERY);
      ok(logs.length === 0, `${tag}: no error log but the movie time query\'s: ${JSON.stringify(logs.slice(0, 3))}`);
    } catch (e) { checks++; bad.push(`${MODEL}, ${tag}: ${e.message.slice(0, 600)}`); }
    x?.pl.close_session();
  }
  if (ON_LAB_MODEL) {
    let x = null;
    try {
      x = open(1500, false);
      const TX_CTRL = 0x30, write = x.port.write;
      x.port.write = function (off, value, size, dbg) {
        const r = write.call(this, off, value, size, dbg);
        if (off === TX_CTRL && this.txEnding) { this.txEnding = false; this.reg[TX_CTRL >> 2] &= ~4; }
        return r;
      };
      x.press('play'); x.wait(4000);
      const l = x.seen();
      ok(l[0]?.[0] === 'start' && !flags(l).some((v) => v & 1) && !l.some(([k]) => k === 'close') && x.idle(), `control, TX enable read back as written: the sound plays and PLAY_SOUND never ends: ${JSON.stringify(l)}`);
    } catch (e) { checks++; bad.push(`${MODEL}, control: ${e.message.slice(0, 600)}`); }
    x?.pl.close_session();
    let why = null;
    try { x = open(500, false, { speaker_drc: 'on', audio: 'off' }); } catch (e) { why = e.message; }
    ok(/--speaker-drc on: this session has no audio hardware/.test(why ?? ''), `--speaker-drc on without the audio hardware is refused: ${why}`);
  }
  // the sound IC's DRC on the speaker (--speaker-drc on; A-WM8946-4, 4.5.10) with the driver's words, the knee read
  // from the registers: below it the slope is 1, so the memo leaves as much louder as the knee's output is above its
  // input (E143, E146: the equaliser has taken 3 dB); above it 0, so it leaves at the knee's output (E147)
  let y = null;
  try {
    y = open(1500, false, { speaker_drc: 'on' });
    const { s, press, wait, wav, pl } = y, regs = s.audio_hw.codec.chip.regs;
    y.out(); let r = null;
    const tap = y.port.startTap;
    y.port.startTap = (t) => { r = [276, 277, 278, 279, 280].map((n) => regs.get(n)); tap(t); };
    press('play'); wait(1000);
    const o = y.out(), v = s.audio_hw.codec.chip.starts.at(-1).volume, pga = outputPgaDb(v['0x28']), level = LEVEL + digitalDb(v['0x0a']) + eqResponse(y.eq, TONE, wav.rate), knee = [-0.75 * (r[3] >>> 5 & 63), -0.75 * (r[3] & 31)], want = level > knee[0] ? knee[1] : level + knee[1] - knee[0];
    ok((r[0] & 0xff) === 3 && (r[2] & 63) === 40 && Math.abs(o.db - want - pga) < 0.1, `--speaker-drc on: the memo, ${level.toFixed(2)} dB in front of the DRC, its knee at ${knee}, leaves it at ${want.toFixed(2)} dB, the PGA's ${pga} behind it: ${JSON.stringify(o)}, R276 on ${r}`);
    ok(pl.stand_ins_in_use().includes('A-WM8946-4'), '--speaker-drc on: A-WM8946-4 is listed');
  } catch (e) { checks++; bad.push(`${MODEL}, --speaker-drc on: ${e.message.slice(0, 600)}`); }
  y?.pl.close_session();
  return { bad, checks };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { memo: ['a sound memo', soundMemoSession], play: ['a sound memo played', soundPlaySession] }, which = process.argv[2];
  if (which && !parts[which]) { console.error(`test_soundmemo.mjs: ${which}: not ${Object.keys(parts).join(' or ')}`); process.exit(2); }
  for (const [name, run] of which ? [parts[which]] : Object.values(parts)) {
    const r = await run();
    console.log(`${name} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    if (r.bad.length) process.exitCode = 1;
  }
}
