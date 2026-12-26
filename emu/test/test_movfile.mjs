// A movie recording's .MOV file (S-MOVFILE, A-MOVPIC; src/lab/movfile.mjs, src/lab/storage.mjs write_movie,
// src/lab/camapp.mjs movfile_run; docs/hle-gaps/4.3.md 4.3.81), read back with emu/refs/mov.mjs, a reader written from
// the public specifications:
//   movfileUnits   (firmware-free) a file at each rate code and each size: moov before an empty mdat, the time code's
//                  sample first in a second, then the pictures and the sound, and what Play Movie's check on CPU 1 asks
//                  for (docs/hle-gaps/4.8.md 4.8.54: ftyp's length, an edit list in each track, TAGS's first bytes);
//                  only atoms inside moov that the firmware's parser knows; the picture track one I_PCM
//                  picture of the frame given and a skipped picture for each later frame, the times the rate's; the
//                  sound the bytes given, a silence given as its length zeros, at 48 kHz 16 bits and 96 kHz 24 bits;
//                  the start's time code in the library's count, drop frame or not; the pieces the file's bytes.
//                  Refused: a rate code without a rate, no frames, half a sample, drop frame at 25 a second. Controls:
//                  the reader refuses the file with a chunk's offset, a macroblock's type or a time table's count
//                  changed
//   movfileSession (E143, E146's dial, E147's still / movie switch; play sessions, a blank card) REC, 3 s, REC at Movie
//                  with S-SCENE's live view on and a test signal in the audio port's RX slots:
//                  DCIM/100OMSYS/P1010001.MOV on the card, read independently; its frames and its sound as long as the
//                  time from api_movie's start to its stop within a frame; its sound the slots the port finished in
//                  that time, byte for byte; its picture S-SCENE's frame at the mode's size; its time code the movie
//                  module's store; the time left no higher, on E143 lower (X); the DCF database's one file 100-0001;
//                  on E143 the firmware's own parser (0x5052afc4) takes it and reads its rate, its frames, its sound's
//                  rate and the model name; S-MOVFILE and A-MOVPIC listed. Then a REC of 0.5 s leaves no file (the
//                  recorder's least, D), and at P the next still is P1010002.JPG. The control, the mutant no-movfile:
//                  no file, the time left the standby's, the still P1010001.JPG. Then a second movie with S-SOUNDIN's
//                  tone at the sound input: its sound track is the tone, its time code the raw count the movie module
//                  gave its first frame (not 0: Rec Run goes on), and a file put on the card while it is recorded is
//                  refused (player.mjs card_put); and PLAY on it: the firmware's movie player
//                  (H-MOVPSTART) opens the lab's file and shows the movie view, its record the file's size in pixels,
//                  rate, length and time code. Last, OK and its menu's Play Movie: the camera's checks take the lab's
//                  file, the decoder reads its headers (S-VDEC), and CPU 1 stops by name at the main half (as in
//                  test_playmovie.mjs)
//   movfileSoundSession (the same bodies) REC at P: the sound at the picture's time (its comment)
//   node emu/test/test_movfile.mjs [units|session|sound]        (OM_EMU_MODEL=E146 or E147 for those)
import { fileURLToPath } from 'node:url';
import { readMov, readAvc, atoms } from '../refs/mov.mjs';
import { RETURNS, RECORD, MOVIE, MENU } from './test_playmovie.mjs';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const join = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const same = (a, b) => a.length === b.length && Buffer.compare(a, b) === 0;
// The atoms the firmware's parser knows inside moov (E143's table at run-time 0x606d8a1c, D): it skips an unknown one
// by its parent's size
const KNOWN = new Set(['moov', 'mvhd', 'trak', 'tkhd', 'tref', 'chap', 'edts', 'elst', 'mdia', 'mdhd', 'hdlr', 'minf', 'vmhd', 'smhd', 'dinf', 'dref', 'alis', 'stbl', 'stsd', 'stts', 'ctts', 'stsc', 'stsz', 'stco', 'stss', 'sdtp',
  'load', 'gmhd', 'gmin', 'text', 'udta', 'free', 'tmcd', 'uuid', 'co64']);
const PARENTS = new Set(['moov', 'trak', 'mdia', 'minf', 'dinf', 'stbl', 'gmhd']);
const unknown = (b, a) => (PARENTS.has(a.type) ? atoms(b, a.data, a.end).flatMap((c) => [...(KNOWN.has(c.type) ? [] : [`${a.type}/${c.type}`]), ...unknown(b, c)]) : []);
const secondsOf = (t) => t.samples.time / t.timescale;
// one channel of 16-bit stereo: its peak, and the part of its power at hz
const toneOf = (b, ch, rate, hz) => {
  const v = new DataView(b.buffer, b.byteOffset, b.length), n = b.length >> 2;
  let peak = 0, all = 0, re = 0, im = 0;
  for (let i = 0; i < n; i++) { const x = v.getInt16(4 * i + 2 * ch, true), a = 2 * Math.PI * hz * i / rate; peak = Math.max(peak, Math.abs(x)); all += x * x; re += x * Math.cos(a); im += x * Math.sin(a); }
  return { peak, part: 2 * (re * re + im * im) / n / all };
};
const soundOf = (b, t) => { const [o, n] = t.samples.at(0); return b.subarray(o, o + n * t.samples.count); };

export async function movfileUnits() {
  const t = tester(), { ok } = t;
  const { movFile, pieces, MOV_RATES, tcFrames } = await import('../src/lab/movfile.mjs');
  // a frame whose samples tell their place (0 and 255 among them), as S-SCENE's rows: Y Cb Y Cr
  const Y = (x, y) => (7 * x + 13 * y) & 255, C = (x, y, k) => (3 * (x >> 1) + 5 * (y >> 1) + 90 * k) & 255;
  const frameOf = (w, h) => [w, h, Array.from({ length: h }, (_, y) => { const r = new Uint8Array(2 * w); for (let x = 0; x < w; x++) { r[2 * x] = Y(x, y); r[2 * x + 1] = C(x, y, x & 1); } return r; })];
  const small = { size: [8, 8], jpeg: Uint8Array.of(0xff, 0xd8, 0xff, 0xd9) };
  const base = { frames: 40, tc: { seconds: 0, frame: 0, drop: false }, clock: [2026, 12, 24, 1, 2, 3], model: 'om-emu test', thumb: small, screen: small, sound: null };
  const build = (o) => { const f = movFile({ ...base, ...o }), b = join([...pieces(f.runs, 32768)].map((p) => p.slice())); return { f, b, m: readMov(b) }; };
  const pcm16 = Uint8Array.from({ length: 768 }, (_, i) => i * 31 & 255), pcm24 = Uint8Array.from({ length: 2304 }, (_, i) => i * 17 & 255);
  const FPS = { 23: 24000 / 1001, 24: 24, 25: 25, 30: 30000 / 1001, 50: 50, 60: 60000 / 1001 };
  const SIZES = { 23: [640, 480], 24: [4096, 2160], 25: [1280, 720], 30: [1920, 1080], 50: [1280, 720], 60: [3840, 2160] };
  for (const code of Object.keys(FPS)) {
    const [w, h] = SIZES[code], hi = code === '50', frame = frameOf(w, h), drop = code === '30' || code === '60';
    const sound = hi ? { rate: 96000, channels: 2, bytes: 3, runs: [pcm24, 2304 * 3, pcm24] } : { rate: 48000, channels: 2, bytes: 2, runs: [768 * 2, pcm16, pcm16, 768] };
    const { f, b, m } = build({ code: Number(code), frame, sound, tc: { seconds: 3723, frame: 5, drop } }), [v, a, c] = m.tracks, tag = `rate code ${code}, ${w} x ${h}`;
    ok(f.size === b.length && m.top.join() === 'ftyp,moov,mdat,mdat' && m.brand === 'qt  ' && m.tracks.map((x) => x.type).join() === 'vide,soun,tmcd', `${tag}: ${b.length} bytes of ${f.size}, ${m.top}, ${m.tracks.map((x) => x.type)}`);
    const moov = atoms(b).find((x) => x.type === 'moov');
    ok(unknown(b, moov).length === 0, `${tag}: atoms in moov the firmware's parser does not know: ${unknown(b, moov)}`);
    ok(v.width === w && v.height === h && v.samples.count === 40 && Math.abs(secondsOf(v) - 40 / FPS[code]) < 1e-9 && m.timescale === v.timescale && v.samples.sync?.join() === '1', `${tag}: the picture track ${v.width} x ${v.height}, ${v.samples.count} frames in ${secondsOf(v)} s, sync ${v.samples.sync}`);
    const pic = readAvc(b, v), off = [];
    for (let y = 0; y < h; y += 23) for (let x = 0; x < w; x += 29) {
      const y0 = y & ~1, want = [Y(x, y) || 1, ...[0, 1].map((k) => (C(x, y0, k) + C(x, y0 + 1, k) + 1) >> 1 || 1)], got = pic.sample(x, y);
      if (got.join() !== want.join()) off.push([x, y, got, want]);
    }
    ok(off.length === 0, `${tag}: the first picture is not the frame at ${off.length} places, ${JSON.stringify(off[0])}`);
    ok(pic.sps.size.join() === `${w},${h}` && pic.sps.full_range === 1 && pic.sps.matrix === 6 && Math.abs(pic.sps.time_scale / pic.sps.tick / 2 - FPS[code]) < 1e-9
      && pic.pictures.filter((p) => p.type === 'skip').length === 39 && pic.pictures[0].type === 'pcm', `${tag}: ${JSON.stringify(pic.sps)}, ${pic.pictures.length} pictures`);
    const want = join(sound.runs.map((r) => (typeof r === 'number' ? new Uint8Array(r) : r)));
    ok(same(soundOf(b, a), want) && a.entry.rate === sound.rate && a.entry.channels === 2 && a.entry.bits === 8 * sound.bytes && a.format === (hi ? 'lpcm' : 'sowt') && a.samples.count === want.length / (2 * sound.bytes),
      `${tag}: the sound ${a.format} ${JSON.stringify(a.entry)}, ${a.samples.count} samples`);
    const [at] = c.samples.at(0), first = new DataView(b.buffer).getUint32(at), nominal = { 23: 24, 24: 24, 25: 25, 30: 30, 50: 25, 60: 30 }[code];
    // drop frame: 2 numbers left out in each of the hour's minutes but six, and in the two past it
    ok(c.entry.frames === nominal && (c.entry.flags & 1) === (drop ? 1 : 0) && first === 3723 * nominal + 5 - (drop ? 2 * (62 - 6) : 0) && at === atoms(b).findLast((x) => x.type === 'mdat').data,
      `${tag}: the time code ${first} at ${at}, ${JSON.stringify(c.entry)}`);
    // the form CPU 1's check asks for
    const top = atoms(b), traks = atoms(b, moov.data, moov.end).filter((x) => x.type === 'trak'), tags = Buffer.from(b.buffer, b.byteOffset, b.length).indexOf('TAGS', 0, 'latin1') + 4;
    const lists = traks.map((x) => atoms(b, x.data, x.end).map((y) => y.type).join()), udta = [...b.subarray(tags + 4, tags + 12)];
    const head = [0x32, { 23: 1, 24: 2, 25: 3, 30: 4, 50: 6, 60: 7 }[code] << 4 | (code === '23' ? 1 : 2), w >> 8, w & 255, h >> 8, h & 255, ...(hi ? [0x23, 0x54] : [0x22, 0x52])];
    ok(top[0].end === 24 && top[2].end - top[2].at === 8 && v.samples.at(0)[0] === at + 4 && lists.every((l) => l === 'tkhd,edts,mdia') && udta.join() === head.join(),
      `${tag}: ftyp ${top[0].end} bytes, the first mdat ${top[2].end - top[2].at}, the first picture at ${v.samples.at(0)[0]}, the tracks ${lists.join(' ')}, TAGS ${udta} for ${head}`);
    ok(MOV_RATES[code][2] === nominal, `${tag}: ${MOV_RATES[code]}`);
  }
  ok(tcFrames(600, 0, 30, true) === 17982 && tcFrames(60, 2, 30, true) === 1800, `drop frame: 10 minutes ${tcFrames(600, 0, 30, true)}, 1 minute 2 frames ${tcFrames(60, 2, 30, true)}`);
  const one = { code: 30, frame: frameOf(64, 48) };
  const quiet = build(one);
  ok(quiet.m.tracks.map((x) => x.type).join() === 'vide,tmcd', `no sound: ${quiet.m.tracks.map((x) => x.type)}`);
  for (const [o, re] of [[{ code: 26 }, /rate code 26/], [{ frames: 0 }, /0 frames/], [{ sound: { rate: 48000, channels: 2, bytes: 2, runs: [6] } }, /whole samples/], [{ code: 25, tc: { seconds: 0, frame: 0, drop: true } }, /drop frame/]]) {
    let e = null;
    try { movFile({ ...base, ...one, ...o }); } catch (x) { e = x; }
    ok(re.test(e?.message ?? ''), `${JSON.stringify(o)} is refused: ${e?.message}`);
  }
  // a long recording: 250000 frames (70 minutes at 59.94 a second), the sound a silence of their time
  const FRAMES = 250000, long = build({ ...one, code: 60, frames: FRAMES, sound: { rate: 48000, channels: 2, bytes: 2, runs: [1000 * 4] } }), sizes = long.m.tracks[0].samples;
  ok(sizes.count === FRAMES && long.f.size === long.b.length && Math.abs(secondsOf(long.m.tracks[0]) - FRAMES * 1001 / 60000) < 1e-6 && sizes.at(FRAMES - 1).reduce((p, q) => p + q) <= long.b.length,
    `${FRAMES} frames: ${sizes.count} read back, ${long.b.length} bytes of ${long.f.size}`);
  // past the file's 32 bits: refused by a name of its own, the largest that fits not
  const quietOf = (bytes) => { try { return movFile({ ...base, ...one, sound: { rate: 48000, channels: 2, bytes: 2, runs: [bytes] } }).size; } catch (x) { return x.name; } };
  ok(quietOf(2 ** 32 - 65536) > 2 ** 32 - 65536 && quietOf(2 ** 32 - 4) === 'MovLimit' && quietOf(2 ** 32 + 4) === 'MovLimit', `4 GiB of sound: ${[2 ** 32 - 65536, 2 ** 32 - 4, 2 ** 32 + 4].map(quietOf)}`);
  // the controls: the reader sees a file that is not consistent
  const find = (b, type) => Buffer.from(b.buffer, b.byteOffset, b.length).indexOf(type, 0, 'latin1');
  for (const [name, change, re] of [
    ['a chunk past the file', (b) => { b[find(b, 'stco') + 12] = 0x7f; }, /in no mdat/],
    ['a macroblock of another type', (b) => { const [o] = quiet.m.tracks[0].samples.at(0); b[o + 4 + (b[o + 4 + 7] === 0x0d ? 7 : 0) + 392] ^= 0x04; }, /macroblock|I_PCM|alignment/],
    ['a frame less in the time table', (b) => { b[find(b, 'stts') + 15 - 4] -= 1; }, /time table/]]) {
    const b = quiet.b.slice();
    change(b);
    let e = null;
    try { readAvc(b, readMov(b).tracks[0]); } catch (x) { e = x; }
    ok(re.test(e?.message ?? ''), `the control, ${name}: ${e?.message ?? 'read without an error'}`);
  }
  return { checks: t.checks, bad: t.bad };
}

const PARSER = 0x5052AFC4;                 // E143's movie parser (D): a0 its record, the path at +0; what it reads from +64 on
// REC at P (E147's REC; E143 and E146 with the REC button's setting 48 at 44), a headphone plugged in (switch 0x1711,
// docs/hle-gaps/4.5.md 4.5.8: UI_OUT's monitor is what opens RX there): the audio port's RX runs about 0.1 s after
// the recording's start, so the file's sound starts with silence for that time, and a slot's bytes lie at its own time in
// the picture; two recordings in a row, and one at Movie, where RX ran before. Then a recording too long for a file's 32 bits:
// none, the reason logged, no fnode left open and the next recording's file made. With the headphone unplugged RX does not
// run, and the sound is the sound input's over the whole recording: silence, then S-SOUNDIN's tone. Control: movsound-unplaced, the sound
// from the file's start, about 0.1 s ahead of the picture and as much shorter
export async function movfileSoundSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { API_SET } = await import('../src/lab/menu.mjs');
  for (const mutant of [null, 'movsound-unplaced']) {
    const tag = mutant ? `${MODEL}, the mutant ${mutant}` : `${MODEL}, REC at P`;
    let pl = null;
    try {
      const { card } = await formatCard();
      const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
      pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
      pl.open_session();
      const s = pl.session, lab = s.lab, ca = s.camapp, port = lab.sim.m.devices.audio;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const rec = (ms) => { s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(ms); };
      const names = s.status().mode_dial_positions.map((p) => p.name);
      const movie = (on) => { if (MODEL === 'E147') pl.run_input({ type: 'switch', id: 'still_movie', value: on ? 1 : 2 }); else s.switch_input('mode_dial', names.indexOf(on ? 'MOVIE' : 'P')); ca.pump(); idle(1500); };
      const movies = () => { const v = openVolume((lba, n) => card.read(lba, n)), at = (dir, name) => v.list(dir).find((e) => e.name === name), top = at(undefined, 'DCIM'), dir = top && at(top.cluster, '100OMSYS'); return dir ? v.list(dir.cluster).filter((e) => e.name.endsWith('.MOV')).map((e) => Uint8Array.from(v.data(e))) : []; };
      const heard = [];
      let n = 0;
      port.rxBytes = (r) => { const b = new Uint8Array(r.len); for (let i = 0; i < b.length; i++) b[i] = (i * 7 + n * 11) & 255 || 1; n += 1; heard.push({ t0: r.t0, end: r.end, b }); return b; };
      idle(500);
      if (MODEL !== 'E147') { lab.call(API_SET, { d0: 48, d1: 44 }, null, null, 50000000); s.settle('test'); idle(300); movie(true); movie(false); }
      const one = (where, late) => {
        const k = movies().length;
        rec(2000); rec(1500);
        const m = ca.movframes, b = movies()[k];
        if (!b) { ok(false, `${tag}, ${where}: no file`); return; }
        const mov = readMov(b), a = mov.tracks.find((x) => x.type === 'soun'), v = mov.tracks.find((x) => x.type === 'vide'), snd = soundOf(b, a), slots = heard.filter((h) => h.end > m.t0 && h.end <= m.stopped);
        const want = Math.max(0, Math.round((slots[0].t0 - m.t0) / 1e9 * a.entry.rate)) * 4, front = snd.findIndex((x) => x !== 0), ahead = (secondsOf(v) - secondsOf(a)) * 1000;
        const said = `${front / 4 / a.entry.rate * 1000} ms of silence, RX ${(slots[0].t0 - m.t0) / 1e6} ms after the start; the sound ${ahead.toFixed(1)} ms shorter than the picture`;
        if (mutant) ok(!late || (front === 0 && ahead > 50), `${tag}, ${where}: ${said}`);
        else ok((late ? want / 4 / a.entry.rate > 0.05 : want / 4 / a.entry.rate < 0.01) && front === want && same(snd.subarray(want), join(slots.map((h) => h.b))) && Math.abs(ahead) < 1000 / m.fps + 6, `${tag}, ${where}: ${said}`);
      };
      s.switch_input('fw_1711', 0); ca.pump(); idle(300);
      one('REC at P', true); one('the second', true);
      if (!mutant) {
        const k = movies().length, next = s.storage.next_file;
        const said = [], take = ca.take_log;
        ca.take_log = function () { const l = take.call(this); said.push(...l); return l; };   // (the player takes it at each input)
        rec(2000);
        // (a sound of 4 GiB, as its length: the lab's own way of keeping a silence)
        ca.movfile.sound.runs.push(2 ** 32);
        rec(1500);
        ok(movies().length === k && s.storage.next_file === next && [...said, ...ca.log].some((l) => l[0] === 'movfile' && /longer than the file can hold/.test(l[1])) && !ca.movfile, `${tag}, past 4 GiB: ${movies().length - k} files, the next number ${next} then ${s.storage.next_file}`);
        delete ca.take_log;
        one('after it', true);
        movie(true); one('REC at Movie', false);
        movie(false); s.switch_input('fw_1711', 1); ca.pump(); idle(300);
        for (const tone of [null, { tone: 1000, level: -12 }]) {
          s.sound_input(tone);
          const k = movies().length, starts = port.rxStats.starts;
          rec(2000); rec(1500);
          const m = ca.movframes, b = movies()[k], mov = b && readMov(b), a = mov?.tracks.find((x) => x.type === 'soun'), v = mov?.tracks.find((x) => x.type === 'vide');
          const snd = a ? soundOf(b, a) : new Uint8Array(), peak = snd.length ? new Int16Array(snd.slice().buffer).reduce((p, x) => Math.max(p, Math.abs(x)), 0) : null;
          ok(a && port.rxStats.starts === starts && Math.abs(secondsOf(a) - (m.stopped - m.t0) / 1e9) < 1e-3 && secondsOf(a) >= secondsOf(v) && (tone ? Math.abs(peak / (10 ** (-12 / 20) * 32767) - 1) < 0.01 : peak === 0),
            `${tag}, no headphone, ${tone ? 'a tone' : 'silence'}: RX starts ${port.rxStats.starts - starts}, the sound ${a && secondsOf(a)} s for ${(m.stopped - m.t0) / 1e9} s, peak ${peak}`);
        }
        // the headphone moved during the recording: its monitor's RX covers a part, and the tone is there all the time;
        // the sound set off before it (MODE_MOVIE_RECORD_SOUND): the firmware's rule sets it on again at REC, at P and
        // at Movie at the playback's rate, so the track has its sound
        delete port.rxBytes;
        const jack = (v) => { s.switch_input('fw_1711', v); ca.pump(); };
        const sound = (v) => { lab.call(API_SET, { d0: 102, d1: v }, null, null, 50000000); s.settle('test'); idle(300); return lab.get(102); };
        const cases = [['a headphone plugged in during it', 1, 0], ['a headphone pulled out during it', 0, 1], ['the sound set off', 1, 1, 'P'], ['the sound set off, at Movie', 1, 1, 'Movie']];
        for (const [what, before, during, off = null] of cases) {
          jack(before); if (off === 'Movie') movie(true); idle(500);
          const k = movies().length, slots = port.rxStats.slots, was = off ? sound(0) : null;
          rec(1500); const is = lab.get(102); jack(during); idle(1500); rec(1500);
          if (off === 'Movie') movie(false);
          const b = movies()[k], mov = b && readMov(b), a = mov?.tracks.find((x) => x.type === 'soun'), v = mov?.tracks.find((x) => x.type === 'vide');
          const pcm = a ? new Int16Array(soundOf(b, a).slice().buffer) : [], part = 9600, peaks = [];
          for (let i = 0; i + part <= pcm.length; i += part) peaks.push(pcm.subarray(i, i + part).reduce((p, x) => Math.max(p, Math.abs(x)), 0));
          const rx = port.rxStats.slots - slots, tone = 10 ** (-12 / 20) * 32767, ahead = a ? (secondsOf(v) - secondsOf(a)) * 1000 : null;
          ok(a && peaks.length > 20 && peaks.every((p) => Math.abs(p / tone - 1) < 0.01) && (off === 'P') === (rx === 0) && ahead < 100 && is === 1 && was === (off ? 0 : null),
            `${tag}, ${what}: ${rx} RX slots, setting 102 ${was} before REC and ${is} after, the peaks of each 0.1 s ${peaks.join(' ')}, the sound ${ahead?.toFixed(1)} ms shorter than the picture`);
        }
        jack(1); idle(300);
      }
      ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
    } catch (e) { ok(false, `${tag}: ${e.message.slice(0, 800)}`); }
    pl?.close_session();
  }
  return { checks: t.checks, bad: t.bad };
}

export async function movfileSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { MOVIE_FILE_E143, MOVIE_LEFT_E143 } = await import('../src/fw/facts-const.mjs');
  const F = MODEL === 'E143' ? MOVIE_FILE_E143 : FACTS[MODEL].movie_file, words = (MODEL === 'E143' ? MOVIE_LEFT_E143 : FACTS[MODEL].movie_left).words;
  for (const mutant of [null, 'no-movfile']) {
    const tag = mutant ? `${MODEL}, the mutant ${mutant}` : `${MODEL} default`;
    let pl = null;
    try {
      const { card } = await formatCard();
      const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
      pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
      pl.open_session();
      const s = pl.session, lab = s.lab, sim = lab.sim, ca = s.camapp, port = sim.m.devices.audio;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const key = (k, d) => { s.key(k, d); ca.pump(); };
      const names = s.status().mode_dial_positions.map((p) => p.name);
      const movie = (on) => { if (MODEL === 'E147') { pl.run_input({ type: 'switch', id: 'still_movie', value: on ? 1 : 2 }); ca.pump(); } else { s.switch_input('mode_dial', names.indexOf(on ? 'MOVIE' : 'P')); ca.pump(); } idle(1500); };
      const files = () => {
        const v = openVolume((lba, n) => card.read(lba, n)), out = [];
        const walk = (dir, at) => { for (const e of v.list(dir)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster, `${at}${e.name}/`); else out.push({ path: at + e.name, size: e.size, data: () => v.data(e) }); } };
        walk(undefined, '');
        return out;
      };
      const paths = () => files().map((f) => f.path).join(' '), left = () => sim.u32(words[0]) >>> 0;
      const rec = (ms) => { key('rec', 'down'); idle(100); key('rec', 'up'); idle(ms); };
      // the test's signal in each RX slot, and the slots as the port finishes them (the lab's own are silence)
      const heard = [];
      let n = 0;
      port.rxBytes = (r) => { const b = new Uint8Array(r.len); for (let i = 0; i < b.length; i++) b[i] = (i * 7 + n * 11) & 255; n += 1; heard.push({ end: r.end, b }); return b; };
      idle(500);
      pl.submit({ type: 'scene', change: { liveview: true, preset: 'chart' } }); pl.tick();
      movie(true); idle(500);
      const left0 = left(), store = [sim.u32(F.tc.store) >>> 0, sim.read(F.tc.store + 4, 1)[0]];
      rec(3000);
      const view = ca.movfile?.view ?? null;
      rec(1500);
      const m = ca.movframes, seconds = (m.stopped - m.t0) / 1e9, frame = 1 / m.fps, used = pl.stand_ins_in_use(), left1 = left();
      if (mutant) {
        ok(paths() === '' && left1 === left0 && !used.includes('S-MOVFILE') && used.includes('S-MOVFRAMES'), `${tag}: no file (${paths()}), the time left ${left0} then ${left1}`);
      } else {
        const list = files(), f = list[0];
        ok(list.length === 1 && f.path === 'DCIM/100OMSYS/P1010001.MOV' && used.includes('S-MOVFILE') && used.includes('A-MOVPIC'), `${tag}: REC, 3 s, REC leaves ${paths()}`);
        const b = Uint8Array.from(f.data()), mov = readMov(b), of = (k) => mov.tracks.find((x) => x.type === k), v = of('vide'), a = of('soun'), c = of('tmcd');
        ok(b.length === f.size && seconds > 3 && Math.abs(secondsOf(v) - seconds) <= frame && v.samples.count === Math.floor(seconds * m.fps), `${tag}: ${v.samples.count} frames, ${secondsOf(v).toFixed(4)} s of picture in ${seconds.toFixed(4)} s recorded (a frame ${frame.toFixed(4)} s)`);
        ok(Math.abs(secondsOf(c) - seconds) <= frame && new DataView(b.buffer).getUint32(c.samples.at(0)[0]) === store[0] * c.entry.frames + store[1], `${tag}: the time code track ${secondsOf(c).toFixed(4)} s from the store's ${store}`);
        const slots = heard.filter((h) => h.end > m.t0 && h.end <= m.stopped);
        if (port.status().rx) {
          ok(slots.length > 700 && a && same(soundOf(b, a), join(slots.map((h) => h.b))) && Math.abs(secondsOf(a) - seconds) <= frame, `${tag}: the sound is the port's ${slots.length} slots, byte for byte: ${a?.samples.count} samples, ${a && secondsOf(a).toFixed(4)} s`);
        } else ok(!a, `${tag}: no RX on the port in this body's movie standby, no sound track`);
        const pic = readAvc(b, v), want = s.picture_frame(view, [v.width, v.height]), seen = new Set();
        let off = 0;
        for (let y = 0; y < v.height; y += 31) for (let x = 0; x < v.width; x += 37) { const p = pic.sample(x, y)[0]; seen.add(p); if (p !== (want[2][y][2 * x] || 1)) off += 1; }
        ok(view !== null && off === 0 && seen.size > 20 && pic.pictures.length === v.samples.count, `${tag}: the picture is S-SCENE's frame at ${v.width} x ${v.height}: ${off} places differ, ${seen.size} values`);
        const fnode = s.storage.fnode(1);
        ok(s.storage.next_file === 2 && fnode?.folder === 100 && fnode.number === 1, `${tag}: the DCF database's first file ${JSON.stringify(fnode)}, the next number ${s.storage.next_file}`);
        ok(left1 <= left0 && (MODEL !== 'E143' || left1 < left0), `${tag}: the time left ${left0} in the standby before, ${left1} after`);
        if (MODEL === 'E143') {
          const at = lab.alloc(new Uint8Array(1024), 8), u8 = (o) => sim.read(at + o, 1)[0];
          sim.write(at, Buffer.from('C:\\DCIM\\100OMSYS\\P1010001.MOV\0', 'latin1'));
          const rc = lab.call(PARSER, { a0: at }, null, null, 200000000).d0 & 0xFFFF;
          s.settle('test: the parser');
          ok(rc === 0 && u8(72) === 60 && sim.u32(at + 76) === v.samples.count && sim.u32(at + 96) === 48000 && Buffer.from(sim.read(at + 112, 11)).toString('latin1') === 'om-emu E143',
            `${tag}: the firmware's parser answers 0x${rc.toString(16)}: ${u8(72)} frames a second, ${sim.u32(at + 76)} frames, ${sim.u32(at + 96)} Hz, '${Buffer.from(sim.read(at + 112, 24)).toString('latin1').replace(/\0+$/, '')}'`);
        }
        rec(400); rec(1000);
        ok(paths() === 'DCIM/100OMSYS/P1010001.MOV' && s.storage.next_file === 2, `${tag}: a REC of half a second leaves no file: ${paths()}`);
      }
      movie(false);
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
      ok(paths() === (mutant ? 'DCIM/100OMSYS/P1010001.JPG' : 'DCIM/100OMSYS/P1010001.MOV DCIM/100OMSYS/P1010002.JPG') && ca.card_images() === 1, `${tag}: the next still: ${paths()}, ${ca.card_images()} image`);
      if (!mutant) {
        // the port's own bytes again, a tone on each channel at the sound input
        delete port.rxBytes;
        const TONE = [1000, 440], LEVEL = [-12, -20];
        movie(true);
        pl.submit({ type: 'sound', source: { tone: TONE, level: LEVEL } }); pl.tick(); idle(200);
        rec(1500);
        let put = null;
        try { pl.run_input({ type: 'cardput', files: [{ path: 'NOTE.TXT', base64: 'YWJj', date: null }] }); } catch (e) { put = e.message; }
        ok(/still writing to the card/.test(put) && !paths().includes('NOTE.TXT') && ca.movfile, `${tag}: a file put on the card while a movie is recorded: ${put}`);
        rec(1500);
        const m2 = ca.movframes, sec2 = (m2.stopped - m2.t0) / 1e9, f2 = files().find((f) => f.path.endsWith('P1010003.MOV'));
        ok(f2 !== undefined, `${tag}: the second movie is P1010003.MOV: ${paths()}`);
        const b2 = Uint8Array.from(f2.data()), mov2 = readMov(b2), a2 = mov2.tracks.find((x) => x.type === 'soun'), v2 = mov2.tracks.find((x) => x.type === 'vide'), c2 = mov2.tracks.find((x) => x.type === 'tmcd');
        const heard2 = a2 ? [0, 1].map((ch) => toneOf(soundOf(b2, a2), ch, a2.entry.rate, TONE[ch])) : [];
        ok(heard2.length === 2 && heard2.every(({ peak, part }, ch) => Math.abs(peak / (32767 * 10 ** (LEVEL[ch] / 20)) - 1) < 0.01 && part > 0.99) && Math.abs(secondsOf(a2) - sec2) <= frame,
          `${tag}: the tone at the sound input comes back from the file: ${JSON.stringify(heard2)}, ${a2 && secondsOf(a2).toFixed(4)} s of ${sec2.toFixed(4)}`);
        const first = new DataView(b2.buffer).getUint32(c2.samples.at(0)[0]);
        ok(first > 90 && first === m2.tc?.first, `${tag}: its time code starts at the recording's first count: ${first}, ${JSON.stringify(m2.tc)}`);
        // PLAY: the movie player's open, file information and close (test_playmovie.mjs) on the lab's file
        const rcs = [[], [], []];
        let record = null;
        RETURNS[MODEL].forEach((at, i) => lab.observe(at, (l, r) => {
          rcs[i].push(r.d0 & 0xffff);
          if (i !== 1) return;
          const x = lab.sim.read(r.d3 >>> 0, 548), d = new DataView(x.buffer, x.byteOffset);
          record = { size: [d.getUint16(RECORD.width, true), d.getUint16(RECORD.height, true)], fps: d.getUint16(RECORD.fps, true), length: d.getUint32(RECORD.length, true), tc: [d.getUint32(RECORD.timecode, true), d.getUint16(RECORD.timecode + 4, true)] };
        }, 'test: the movie player'));
        movie(false);
        key('play', 'down'); idle(100); key('play', 'up');
        for (let i = 0; i < 40 && s.status().gui_name !== MOVIE; i++) idle(100);
        idle(600);
        const gui = s.status().gui_name;
        ok(gui === MOVIE && rcs.every((l) => l.length > 0 && l.every((v) => v === 0)), `${tag}: PLAY on the lab's own file: ${gui}, the player's answers ${JSON.stringify(rcs)}`);
        // (the length in 1/600 s, the longer of the picture and the sound; under a minute no number is left out of a drop frame time code)
        ok(record?.size.join() === [v2.width, v2.height].join() && record.fps === Math.round(m2.fps) && Math.abs(record.length / 600 - Math.max(secondsOf(v2), secondsOf(a2))) < 1 / 300 && record.tc[0] * c2.entry.frames + record.tc[1] === first,
          `${tag}: the player's record ${JSON.stringify(record)}, the file ${v2.width} x ${v2.height}, ${secondsOf(v2).toFixed(4)} s of picture, ${secondsOf(a2).toFixed(4)} s of sound, from ${first}`);
      }
      ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
      if (!mutant) {
        const press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(1500); return s.status().gui_name; }, menu = press('ok');
        let stop = '';
        try { stop = press('ok'); } catch (e) { stop = e.message; }
        ok(menu === MENU && /the movie decoder's main half is not modelled: unit 0/.test(stop) && s.lab.sim.m.devices.vdec.jobs === 1, `${tag}: OK, then Play Movie on the lab's own file: ${menu}, ${stop.slice(0, 300)}`);
      }
    } catch (e) { ok(false, `${tag}: ${e.message.slice(0, 800)}`); }
    try { pl?.close_session(); } catch { /* stopped at the decoder */ }
  }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: movfileUnits, session: movfileSession, sound: movfileSoundSession }, which = process.argv[2] ? [process.argv[2]] : Object.keys(parts);
  let failed = 0;
  for (const k of which) {
    if (!parts[k]) { console.error(`test_movfile.mjs: ${k}: not units, session or sound`); process.exit(2); }
    const r = await parts[k]();
    console.log(`a movie recording's file (${k}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
