// A sound memo recorded from playback (H-RECSOUND, src/lab/rec.mjs; A-SCA-1, src/dev/audio.mjs; docs/hle-gaps/4.5.md
// 4.5.7):
//   soundMemoSession  (firmware; the process's model, E143, E146 and E147) with S-SOUNDIN's 1 kHz at -12 dB at the
//                  sound input: S2, PLAY, OK (the wizard), its fifth entry (the microphone), Start. Start comes back
//                  with REC_MAIN and REC_SOUND waiting, the port's RX running and no H-YIELDREST error; the screen's
//                  counter runs; OK stops and the .WAV is beside the picture, read back by the independent reader
//                  (refs/volume.mjs): its header's format and sizes, as long as the recording by lab time, and after
//                  its first 0.2 s (silent, the firmware's) one sine without a break, each sample within 2 steps of
//                  the fit. The status lists H-RECSOUND and A-SCA-1, whose copies carried every byte after the silent
//                  start; the card is at rest. Then a second picture and a memo of it stopped by MENU. On E143 also
//                  with MODE_AUDIO_QUALITY at 1 (96 kHz 24-bit)
//   Controls (E143): S-MODACK answering the request, as before, ends at Start in H-YIELDREST's error; a session
//                  without the audio hardware is refused at Start by name
//   node emu/test/test_soundmemo.mjs     (OM_EMU_MODEL=E146 or E147 for the others)
import { fileURLToPath } from 'node:url';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';

export const SOUNDMEMO_BODIES = ['E143', 'E146', 'E147'];
const TONE = 1000, LEVEL = -12, QUIET_S = 0.2, WAITS = ['REC_MAIN', 'REC_SOUND'];

// a RIFF WAVE file's chunks: {format, channels, rate, align, bits, data}; throws where they do not fit the file
function readWav(b) {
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
function samples(w, c) {
  const n = w.bits / 8, out = new Float64Array(Math.floor(w.data.length / w.align));
  for (let i = 0; i < out.length; i++) { let x = 0; for (let k = 0; k < n; k++) x |= w.data[i * w.align + c * n + k] << (8 * k); out[i] = x << (32 - w.bits) >> (32 - w.bits); }
  return out;
}
// the sine of `hz` fitted to x from sample `from` over whole periods: its peak, and a sample's largest distance from it
function sineFit(x, from, rate, hz) {
  const w = 2 * Math.PI * hz / rate, n = Math.floor((x.length - from) * hz / rate) * rate / hz;
  let s = 0, c = 0, off = 0;
  for (let i = 0; i < n; i++) { s += x[from + i] * Math.sin(w * i); c += x[from + i] * Math.cos(w * i); }
  s *= 2 / n; c *= 2 / n;
  for (let i = from; i < x.length; i++) off = Math.max(off, Math.abs(x[i] - s * Math.sin(w * (i - from)) - c * Math.cos(w * (i - from))));
  return { peak: Math.hypot(s, c), off };
}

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
        const d = samples(w, c), q = Math.round(QUIET_S * rate), fit = sineFit(d, q, rate, TONE), want = 10 ** (LEVEL / 20) * 2 ** (bits - 1);
        ok(d.subarray(0, q).every((v) => v === 0) && Math.abs(fit.peak / want - 1) < 0.01 && fit.off < (hires ? 4 : 2), `${tag}: channel ${c} is silent for ${QUIET_S} s, then one sine at ${LEVEL} dB: peak ${fit.peak} (${want}), a sample ${fit.off} off at most`);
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await soundMemoSession();
  console.log(`a sound memo (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
