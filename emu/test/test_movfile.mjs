// A movie recording's .MOV file (S-MOVFILE, A-MOVPIC; src/lab/movfile.mjs, src/lab/storage.mjs write_movie,
// src/lab/camapp.mjs movfile_run; docs/hle-gaps/4.3.md 4.3.81), read back with emu/refs/mov.mjs, a reader written from
// the public specifications:
//   movfileUnits   (firmware-free) a file at each rate code and each size: moov, then a free atom and one mdat to the
//                  file's end (size 0): each chunk the time codes, the pictures and the sound, and what Play Movie's
//                  check on CPU 1 asks for (docs/hle-gaps/4.8.md 4.8.54: ftyp's length, an edit list in each track,
//                  TAGS's first bytes); only atoms inside moov that the firmware's parser knows; the picture track a
//                  coded intra picture of the frame given at the start of each half second, coarser in a long movie,
//                  and only where the coarsest pass 1 GiB at every second or fourth, never more than 2 s apart (4.8.59),
//                  and a skipped picture for each other frame, the times the rate's; the sound the bytes given, a
//                  silence given as its length zeros, at 48 kHz 16 bits and 96 kHz 24 bits, each chunk of it behind the pictures of its time
//                  (4.8.57); the start's time code in the library's count, drop frame or not; the pieces the file's
//                  bytes. Refused: a rate code without a rate, no frames, half a sample, drop frame at 25 a second.
//                  Controls: the reader refuses the file with a chunk's offset, a byte of a picture or a time table's
//                  count changed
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
//                  rate, length and time code. Last, OK and its menu's Play Movie: the camera plays the
//                  lab's file to its end, picture by picture, and is back at its view (S-VDEC; as in
//                  test_playmovie.mjs)
//   movfileSoundSession (the same bodies) REC at P: the sound at the picture's time (its comment)
//   movfileOldSession (the 16 bodies of the fact movie_second_file; docs/model-survey.md finding 203) REC, 3 s, REC on a
//                  blank card of 4 GiB (at 8 the time left is 1740 s, 29 minutes, on six bodies whatever the movies take,
//                  X; the firmware's longest movie, I) at the start's dial position: P1010001.MOV in the body's folder,
//                  read independently: its frames the recording's, its sound a silence as long (no sound input came),
//                  its picture S-SCENE's frame at the mode's size, its time code the raw count of movtc_run, 0 on a body without one; the
//                  body's own parser (E143's 0x5052afc4 there) takes it and reads its rate, frames, sound rate and the
//                  model name; a second movie's time code goes on from the first's where the body has one; short movies
//                  until the module's time left is below the standby's; a write that falls short leaves no file, and
//                  its number is not given again; the next still has the next number. The control, the mutant
//                  no-movfile: no file, the time left the standby's, the still P1010001.JPG
//   movfileFilmSession (FILM_BODIES: one for each form of the fact movie_second_rate's true24) the movie mode's rate code
//                  24 at 1920 x 1080 and at 4096 x 2160: the file's pictures come 23.976 or 24.00 a second by the
//                  independent reader, as FILM_BODIES has it from the code
//                  Also the sound path's places in the image as OLD_SOUND pins them (finding 205), a part away or
//                  doubled refused
//   movfileOldSoundSession (the same 16, in bin/test.mjs OLD_SOUND_BODIES; docs/model-survey.md finding 205) short movies
//                  with a tone at the sound input, each sample of the file the tone's own at its lab time within its
//                  rounding: at the recording level 0 as stated, at -10 and +10 with the body's gain (clipped where it
//                  passes full scale), with a plug in the microphone jack as stated again, and at 96 kHz and 24 bits
//                  where the body's setting asks for it. Controls: before the input, with MODE_MOVIE_RECORD_SOUND off
//                  and after sound:off the track is a silence, and with the path away from the image the input is refused.
//                  oldsoundhw: the same with --audio on (E134, E137, E139, E144, E148; docs/hle-gaps/4.5.md 4.5.11): the
//                  audio port records nothing in a movie there, so the file is the same
//   node emu/test/test_movfile.mjs [units|session|sound|old [MUTANT]|oldsound|oldsoundhw|film]   (OM_EMU_MODEL=E146 or
//                  E147 for session and sound, one of the 16 for old and oldsound, one of FILM_BODIES for film)
import { fileURLToPath } from 'node:url';
import { readMov, readAvc, atoms } from '../refs/mov.mjs';
import { RETURNS, RECORD, MOVIE, MENU } from './test_playmovie.mjs';
import { movieVendor } from '../src/fw/facts-movfile.mjs';
import { COUNTER_MODE, START_PROMPT } from './test_movieid.mjs';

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
// how far a sample may be from the frame's at the encoder's quantizer 22 (src/lab/movfile.mjs QP; its step is 8), where
// the frame has edges in every block
const CODED = 16;
const soundOf = (b, t) => join(t.samples.chunks.map(([o, n]) => b.subarray(o, o + n * t.samples.at(0)[1])));

export async function movfileUnits() {
  const t = tester(), { ok } = t;
  const { movFile, pieces, MOV_RATES, tcFrames, codedPicture } = await import('../src/lab/movfile.mjs');
  // a frame whose samples tell their place (0 and 255 among them), as S-SCENE's rows: Y Cb Y Cr
  // (above 3000 wide in blocks of 32: for the independent reader's time)
  const at32 = (v, w) => (w > 3000 ? v & ~31 : v), Y = (x, y, w) => (7 * at32(x, w) + 13 * at32(y, w)) & 255, C = (x, y, k, w) => (3 * (at32(x, w) >> 1) + 5 * (at32(y, w) >> 1) + 90 * k) & 255;
  const frameOf = (w, h) => [w, h, Array.from({ length: h }, (_, y) => { const r = new Uint8Array(2 * w); for (let x = 0; x < w; x++) { r[2 * x] = Y(x, y, w); r[2 * x + 1] = C(x, y, x & 1, w); } return r; })];
  const small = { size: [8, 8], jpeg: Uint8Array.of(0xff, 0xd8, 0xff, 0xd9) };
  const base = { frames: 40, tc: { seconds: 0, frame: 0, drop: false }, clock: [2026, 12, 24, 1, 2, 3], model: 'om-emu test', thumb: small, screen: small, sound: null };
  const build = (o) => { const f = movFile({ ...base, ...o }), b = join([...pieces(f.runs, 32768)].map((p) => p.slice())); return { f, b, m: readMov(b) }; };
  const pcm16 = Uint8Array.from({ length: 768 }, (_, i) => i * 31 & 255), pcm24 = Uint8Array.from({ length: 2304 }, (_, i) => i * 17 & 255);
  const FPS = { 23: 24000 / 1001, 24: 24, 25: 25, 30: 30000 / 1001, 50: 50, 60: 60000 / 1001 };
  const CHUNK = { 23: 12, 24: 12, 25: 12, 30: 15, 50: 24, 60: 30 };                     // (Movie Edit's table, E143 0x518dae0c..0x518daea8, D)
  const SIZES = { 23: [640, 480], 24: [4096, 2160], 25: [1280, 720], 30: [1920, 1080], 50: [1280, 720], 60: [3840, 2160] };
  for (const code of Object.keys(FPS)) {
    const [w, h] = SIZES[code], hi = code === '50', frame = frameOf(w, h), drop = code === '30' || code === '60';
    const sound = hi ? { rate: 96000, channels: 2, bytes: 3, runs: [pcm24, 2304 * 100, pcm24] } : { rate: 48000, channels: 2, bytes: 2, runs: [768 * 2, pcm16, 768 * 300 - 4, pcm16, 768] };
    const { f, b, m } = build({ code: Number(code), frame, sound, tc: { seconds: 3723, frame: 5, drop } }), [v, a, c] = m.tracks, tag = `rate code ${code}, ${w} x ${h}`;
    ok(f.size === b.length && m.top.join() === 'ftyp,moov,free,mdat' && m.brand === 'qt  ' && m.tracks.map((x) => x.type).join() === 'vide,soun,tmcd', `${tag}: ${b.length} bytes of ${f.size}, ${m.top}, ${m.tracks.map((x) => x.type)}`);
    const moov = atoms(b).find((x) => x.type === 'moov');
    ok(unknown(b, moov).length === 0, `${tag}: atoms in moov the firmware's parser does not know: ${unknown(b, moov)}`);
    ok(v.width === w && v.height === h && v.samples.count === 40 && Math.abs(secondsOf(v) - 40 / FPS[code]) < 1e-9 && m.timescale === v.timescale && v.samples.sync?.join() === v.samples.chunks.flatMap((_, i) => [1 + i * CHUNK[code]]).join(), `${tag}: the picture track ${v.width} x ${v.height}, ${v.samples.count} frames in ${secondsOf(v)} s, sync ${v.samples.sync}`);
    const pic = readAvc(b, v);
    let most = 0, sum = 0, n = 0;
    for (let y = 0; y < h; y += 23) for (let x = 0; x < w; x += 29) {
      const y0 = y & ~1, want = [Y(x, y, w), ...[0, 1].map((k) => (C(x, y0, k, w) + C(x, y0 + 1, k, w) + 1) >> 1)];
      pic.sample(x, y).forEach((s, k) => { const e = Math.abs(s - want[k]); most = Math.max(most, e); sum += e; n += 1; });
    }
    ok(f.video.qp === 22 && most <= CODED && sum / n < 2, `${tag}: the first picture, at the quantizer ${f.video.qp}, is off the frame by ${(sum / n).toFixed(2)} on average, ${most} at most`);
    ok(pic.sps.size.join() === `${w},${h}` && pic.sps.full_range === 1 && pic.sps.matrix === 6 && Math.abs(pic.sps.time_scale / pic.sps.tick / 2 - FPS[code]) < 1e-9
      && pic.pictures.filter((p) => p.type === 'skip').length === 40 - v.samples.sync.length && pic.pictures.filter((p) => p.type === 'intra').length === v.samples.sync.length, `${tag}: ${JSON.stringify(pic.sps)}, ${pic.pictures.length} pictures`);
    const want = join(sound.runs.map((r) => (typeof r === 'number' ? new Uint8Array(r) : r)));
    ok(same(soundOf(b, a), want) && a.entry.rate === sound.rate && a.entry.channels === 2 && a.entry.bits === 8 * sound.bytes && a.format === (hi ? 'lpcm' : 'sowt') && a.samples.count === want.length / (2 * sound.bytes),
      `${tag}: the sound ${a.format} ${JSON.stringify(a.entry)}, ${a.samples.count} samples`);
    // the chunks take turns, a picture chunk of half a second at most and behind it the sound of its time, in the
    // demuxer's whole packets of 1/25 s: less than one behind the pictures
    const [vc, ac] = [v.samples.chunks, a.samples.chunks], half = CHUNK[code], all = [...vc.map((k) => [...k, 0]), ...ac.map((k) => [...k, 1])].sort((p, q) => p[0] - q[0]);
    ok(vc.length === Math.ceil(40 / half) && vc.every(([, k], i) => k === Math.min(half, 40 - half * i)) && ac.every(([o, k], i) => o > vc[i][0] && (i + 1 >= vc.length || o + k * 2 * sound.bytes === vc[i + 1][0] - 4 * vc[i + 1][1])) && all.at(-1)[2] === (ac.length === vc.length ? 1 : 0)
      && ac.slice(0, -1).every(([, k], i) => { const late = half * (i + 1) / FPS[code] - ac.slice(0, i + 1).reduce((n, q) => n + q[1], 0) / sound.rate; return k % (sound.rate / 25) === 0 && late > -1e-9 && late < 1 / 25; }), `${tag}: the chunks ${JSON.stringify(vc)}, ${JSON.stringify(ac)}`);
    const [at] = c.samples.at(0), first = new DataView(b.buffer).getUint32(at), nominal = { 23: 24, 24: 24, 25: 25, 30: 30, 50: 25, 60: 30 }[code];
    // drop frame: 2 numbers left out in each of the hour's minutes but six, and in the two past it
    ok(c.entry.frames === nominal && (c.entry.flags & 1) === (drop ? 1 : 0) && first === 3723 * nominal + 5 - (drop ? 2 * (62 - 6) : 0) && at === atoms(b).findLast((x) => x.type === 'mdat').data,
      `${tag}: the time code ${first} at ${at}, ${JSON.stringify(c.entry)}`);
    // the time code track: a sample a picture, a chunk's right before its pictures, its number the frame's (at 50 and
    // 60 a second one for two frames)
    const codes = Array.from({ length: c.samples.count }, (_, i) => c.samples.at(i)), word = (o) => new DataView(b.buffer).getUint32(o);
    ok(codes.length === 40 && codes.every(([o, n], i) => n === 4 && o === vc[Math.floor(i / half)][0] - 4 * (vc[Math.floor(i / half)][1] - i % half) && word(o) === first + Math.floor(i / (code >= 50 ? 2 : 1))) && Math.abs(secondsOf(c) - secondsOf(v)) < 1e-9, `${tag}: the time codes ${JSON.stringify(codes.map(([o]) => [o, word(o)]))}, ${secondsOf(c)} s`);
    // each chunk has an intra picture, a longer movie's coarser so that they are 96 MiB together, down to the quantizer
    // 38, and past it only where they would be more than 1 GiB; a gap, never more than four chunks, only at 50
    const apart = [8, 60, 240, 3600].map((n) => {
      const r = movFile({ ...base, code: Number(code), frames: n * half, frame }), head = r.runs[0], [i, z] = ['stss', 'stsz'].map((x) => Buffer.from(head.buffer, head.byteOffset, head.length).indexOf(x, 0, 'latin1')), d = new DataView(head.buffer, head.byteOffset);
      const l = [...Array.from({ length: d.getUint32(i + 8) }, (_, k) => d.getUint32(i + 12 + 4 * k) - 1), n * half], gap = Math.max(...l.slice(1).map((v, k) => v - l[k])) / half, bytes = d.getUint32(z + 16);
      return [n, gap, gap === [1, 2, 4].find((g) => bytes * Math.ceil(n / g) <= [1024, 1536, 0, Infinity][g - 1] * 2 ** 20) && (r.video.qp >= 38 || bytes * n <= 96 * 2 ** 20) && (r.video.qp <= 38 || codedPicture(frame, r.video.qp - 4).length * n > 2 ** 30) && (gap === 1 || r.video.qp === 50), r.video.qp];
    });
    ok(apart.every(([, gap, rule, qp]) => gap <= 4 && rule && qp <= 50) && apart.slice(0, 2).every(([, gap, , qp]) => gap === 1 && qp === 22), `${tag}: the chunks between two intra pictures, by the movie's length: ${JSON.stringify(apart)}`);
    // the form CPU 1's check asks for
    const top = atoms(b), traks = atoms(b, moov.data, moov.end).filter((x) => x.type === 'trak'), tags = Buffer.from(b.buffer, b.byteOffset, b.length).indexOf('TAGS', 0, 'latin1') + 4;
    const lists = traks.map((x) => atoms(b, x.data, x.end).map((y) => y.type).join()), udta = [...b.subarray(tags + 4, tags + 12)];
    const head = [0x32, { 23: 1, 24: 2, 25: 3, 30: 4, 50: 6, 60: 7 }[code] << 4 | (code === '23' ? 1 : 2), w >> 8, w & 255, h >> 8, h & 255, ...(hi ? [0x23, 0x54] : [0x22, 0x52])];
    ok(top[0].end === 24 && top[3].data % 32768 === 0 && new DataView(b.buffer).getUint32(top[3].at) === 0 && v.samples.at(0)[0] === at + 4 * half && lists.every((l) => l === 'tkhd,edts,mdia') && udta.join() === head.join(),
      `${tag}: ftyp ${top[0].end} bytes, the data at ${top[3].data}, the first picture at ${v.samples.at(0)[0]}, the tracks ${lists.join(' ')}, TAGS ${udta} for ${head}`);
    ok(MOV_RATES[code][2] === nominal, `${tag}: ${MOV_RATES[code]}`);
  }
  // a frame that is all noise: coarser until a picture has at most 2 MiB; in a movie of 6 hours the coarsest, and then a
  // gap. Of milder noise 40 minutes have an intra picture in each chunk still, coarser than 38: Movie Edit's trim cuts at
  // any chunk (4.8.59; test_playmovie.mjs playMovieEdit has what a gap does to it)
  let seed = 1;
  const noise = (w, h, low = 0, span = 256) => [w, h, Array.from({ length: h }, () => Uint8Array.from({ length: 2 * w }, () => low + ((seed = Math.imul(seed, 1103515245) + 12345 >>> 0) >>> 24) * span / 256))];
  const loud = movFile({ ...base, code: 25, frame: noise(1920, 1088) }), hours = movFile({ ...base, code: 25, frames: 6 * 3600 * 25, frame: noise(640, 480) });
  ok(loud.video.qp > 22 && loud.size < 4 * 2.1 * 2 ** 20 && hours.video.every === 2 && hours.video.qp === 50 && hours.size < 1.6 * 2 ** 30, `noise: at the quantizer ${loud.video.qp} ${loud.size} bytes of 4 pictures, 6 hours at ${hours.video.qp} ${hours.size}, an intra picture in one of ${hours.video.every} chunks`);
  const mild = movFile({ ...base, code: 25, frames: 4800 * 12, frame: noise(1920, 1088, 88, 80) });
  ok(mild.video.every === 1 && mild.video.qp > 38 && mild.video.qp < 50 && mild.size < 1.1 * 2 ** 30, `milder noise, 4800 chunks: an intra picture in one of ${mild.video.every}, at the quantizer ${mild.video.qp}, ${mild.size} bytes`);
  // a picture that changes (shown; S-AESMOOTH's film): each chunk's own, asked for in turn, one coded for the chunks that
  // share it, and each at a quantizer of its own: a dark start does not set a noisy picture's
  const plain = (v) => [1920, 1088, Array.from({ length: 1088 }, () => new Uint8Array(2 * 1920).fill(v))], dim = plain(40), lamp = plain(200), storm = noise(1920, 1088), turns = [dim, dim, storm, lamp, lamp], asked = [];
  const lit = build({ code: 25, frames: 60, frame: dim, shown: (k) => { asked.push(k); return turns[k]; } }), track = lit.m.tracks[0], film = readAvc(lit.b, track), bytes = track.samples.sync.map((n) => track.samples.at(n - 1)[1]);
  ok(asked.join() === '0,1,2,3,4' && lit.f.video.every === 1 && [0, 23, 36, 59].map((i) => film.sample(960, 500, i)[0]).every((y, i) => Math.abs(y - [40, 40, 200, 200][i]) <= 2) && lit.f.video.qp > 22 && bytes[2] > 2 ** 20 && bytes[2] < 2.1 * 2 ** 20 && bytes[0] === bytes[1] && bytes[3] === bytes[4],
    `a changing picture: chunks ${asked}, Y ${[0, 23, 36, 59].map((i) => film.sample(960, 500, i)[0])}, intra pictures of ${bytes} bytes, the coarsest quantizer ${lit.f.video.qp}`);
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
  // S-MOVFILE's sound track as the audio port's slots fill it: its length kept beside its runs, not summed at each slot
  const { CamApp } = await import('../src/lab/camapp.mjs'), port = { recording: null, rxTap: null, sound: null }, app = Object.create(CamApp.prototype), sound = { rate: 48000, channels: 2, bytes: 2 };
  let summed = 0;
  Object.assign(app, { log: [], movframes: { t0: 0 }, movfile: { sound: { ...sound, runs: [], length: 0 }, stopped: false },
    s: { opts: {}, lab: { lab_time: () => 0 } }, movfile_input: (p, f, t0, from, to) => [(to - from) * 4] });
  const kept = app.movfile.sound, slots = 200;
  kept.runs.reduce = (...a) => { summed += 1; return Array.prototype.reduce.apply(kept.runs, a); };
  for (let i = 0; i < slots; i++) app.movfile_fill(port, kept, i * 1e7);
  ok(kept.length === (slots - 1) * 480 * 4 && kept.runs.length === slots - 1 && kept.runs.every((n) => n === 480 * 4) && summed === 0,
    `${slots} fills 10 ms apart: ${kept.length} bytes in ${kept.runs.length} runs, the runs summed ${summed} times`);
  const find = (b, type) => Buffer.from(b.buffer, b.byteOffset, b.length).indexOf(type, 0, 'latin1');
  // the vendor atom's type and size as given, and the rule that reads them, over made-up code
  const vendorOf = (o) => { const { b } = build({ ...one, ...o }), at = find(b, 'prms'), d = new DataView(b.buffer, b.byteOffset); return `${Buffer.from(b.subarray(at - 8, at - 4)).toString('latin1')} ${d.getUint32(at - 4)} ${Buffer.from(b.subarray(at - 4 + d.getUint32(at - 4) + 4).subarray(0, 4)).toString('latin1')}`; };
  const forms = [{}, { vendor: { maker: 'OLYM', prms: 297 } }].map(vendorOf);
  const code = (cmps, n) => Uint8Array.from([...cmps.flatMap((c) => [0xfc, 0xc8, ...Buffer.from(c).reverse(), 0xc8, 9]), 0x28, 0x56, 0xcd, 1, 2, 3, 4, 0x5c, 8, 0x5d, 28, 0x2c, n & 255, n >> 8, 0xcd, ...new Array(200).fill(0xcb)]), read = (c) => { try { const v = movieVendor(c); return `${v.maker} ${v.prms}`; } catch (e) { return e.message; } };
  const rule = [code(['OLYM', 'OMDS'], 467), code(['OLYM'], 247), code(['OMDS'], 467), Uint8Array.from([...code(['OLYM'], 1), ...code(['OLYM'], 1)])].map(read);
  ok(forms.join() === 'OMDS 517 thmb,OLYM 297 thmb' && rule.slice(0, 2).join() === 'OMDS 517,OLYM 297' && /^movieVendor: 0 /.test(rule[2]) && /^movieVendor: 2 /.test(rule[3]), `the vendor atom: ${forms}; the rule: ${rule.join('; ')}`);
  // the controls: the reader sees a file that is not consistent
  for (const [name, change, re] of [
    ['a chunk past the file', (b) => { b[find(b, 'stco') + 12] = 0x7f; }, /in no mdat/],
    ['a byte of a picture', (b) => { const [o, n] = quiet.m.tracks[0].samples.at(0); b[o + (n >> 1)] ^= 0x10; }, /^readAvc: /],
    ['a frame less in the time table', (b) => { b[find(b, 'stts') + 15] -= 1; }, /the time table has 39 samples, the sizes 40/]]) {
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
        if (mutant) ok(!late || front === 0, `${tag}, ${where}: ${said}`);
        else ok((late ? want / 4 / a.entry.rate > 0.05 : want / 4 / a.entry.rate < 0.01) && front === want && v.samples.count === whole((m.stopped - m.t0) / 1e9, m.fps) && ahead <= 0 && same(snd.subarray(want), join(slots.map((h) => h.b)).subarray(0, snd.length - want)) && Math.abs(ahead) < 1000 / m.fps + 6, `${tag}, ${where}: ${said}`);
      };
      s.switch_input('fw_1711', 0); ca.pump(); idle(300);
      one('REC at P', true); one('the second', true);
      if (!mutant) {
        const k = movies().length, next = s.storage.next_file;
        const said = [], take = ca.take_log;
        ca.take_log = function () { const l = take.call(this); said.push(...l); return l; };   // (the player takes it at each input)
        rec(2000);
        // (6.5 hours of it, the sound a silence as its length, the lab's own way of keeping one)
        ca.movframes.t0 -= 6.5 * 3600e9; ca.movfile.sound.runs.unshift(6.5 * 3600 * 192000);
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
          ok(a && port.rxStats.starts === starts && v.samples.count === whole((m.stopped - m.t0) / 1e9, m.fps) && Math.abs(secondsOf(a) - secondsOf(v)) < 1e-3 && secondsOf(a) >= secondsOf(v) && (tone ? Math.abs(peak / (10 ** (-12 / 20) * 32767) - 1) < 0.01 : peak === 0),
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
          // what the port heard has the sound IC's input gain (4.5.9): E147's is 0.75 dB below E143's at the same setting
          const heard = tone * 10 ** ((tag.startsWith('E147') ? -0.75 : 0) / 20), near = (p, x) => Math.abs(p / x - 1) < 0.01;
          ok(a && peaks.length > 20 && peaks.every((p) => near(p, heard) || (off !== 'Movie' && near(p, tone))) && (rx === 0 || peaks.some((p) => near(p, heard))) && (off === 'P') === (rx === 0) && ahead < 100 && is === 1 && was === (off ? 0 : null),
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

// The movies written from here on with an atom `free` of SWELL bytes at their end, about a second's at a camera's bit
// rate (I). Returns what ends it
const SWELL = 32 * 2 ** 20;
function swelled(storage) {
  const write = storage.write_movie;
  storage.write_movie = function (F, drive, make) { return write.call(this, F, drive, () => { const mov = make(); return { ...mov, size: mov.size + SWELL, runs: [...mov.runs, Uint8Array.of(SWELL >>> 24, SWELL >>> 16 & 255, SWELL >>> 8 & 255, SWELL & 255, ...Buffer.from('free')), SWELL - 8] }; }); };
  return () => { delete storage.write_movie; };
}
// the frames a recording of so many seconds leaves in its file on E143, E146 and E147: whole chunks (4.8.59)
const PER_CHUNK = { 24: 12, 25: 12, 30: 15, 50: 24, 60: 30 };
const whole = (seconds, fps) => { const n = PER_CHUNK[Math.round(fps)]; return Math.floor(Math.floor(seconds * fps) / n) * n; };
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
      const m = ca.movframes, seconds = (m.stopped - m.t0) / 1e9, frame = 1 / m.fps, used = pl.stand_ins_in_use(), left1 = left(), kept = whole(seconds, m.fps) * frame;
      if (mutant) {
        ok(paths() === '' && left1 === left0 && !used.includes('S-MOVFILE') && used.includes('S-MOVFRAMES'), `${tag}: no file (${paths()}), the time left ${left0} then ${left1}`);
      } else {
        const list = files(), f = list[0];
        ok(list.length === 1 && f.path === 'DCIM/100OMSYS/P1010001.MOV' && used.includes('S-MOVFILE') && used.includes('A-MOVPIC'), `${tag}: REC, 3 s, REC leaves ${paths()}`);
        const b = Uint8Array.from(f.data()), mov = readMov(b), of = (k) => mov.tracks.find((x) => x.type === k), v = of('vide'), a = of('soun'), c = of('tmcd');
        ok(b.length === f.size && seconds > 3 && Math.abs(secondsOf(v) - kept) < 1e-6 && v.samples.count === whole(seconds, m.fps), `${tag}: ${v.samples.count} frames, ${secondsOf(v).toFixed(4)} s of picture, whole chunks, in ${seconds.toFixed(4)} s recorded (a frame ${frame.toFixed(4)} s)`);
        ok(Math.abs(secondsOf(c) - kept) < 1e-6 && new DataView(b.buffer).getUint32(c.samples.at(0)[0]) === store[0] * c.entry.frames + store[1], `${tag}: the time code track ${secondsOf(c).toFixed(4)} s from the store's ${store}`);
        const slots = heard.filter((h) => h.end > m.t0 && h.end <= m.stopped);
        if (port.status().rx) {
          ok(slots.length > 700 && a && same(soundOf(b, a), join(slots.map((h) => h.b)).subarray(0, soundOf(b, a).length)) && Math.abs(secondsOf(a) - kept) < 1e-3, `${tag}: the sound is the port's ${slots.length} slots, byte for byte: ${a?.samples.count} samples, ${a && secondsOf(a).toFixed(4)} s`);
        } else ok(!a, `${tag}: no RX on the port in this body's movie standby, no sound track`);
        const pic = readAvc(b, v), want = s.picture_frame(view, [v.width, v.height]), seen = new Set();
        let off = 0;
        for (let y = 0; y < v.height; y += 31) for (let x = 0; x < v.width; x += 37) { const p = pic.sample(x, y)[0]; seen.add(p); if (Math.abs(p - want[2][y][2 * x]) > CODED) off += 1; }
        ok(view !== null && off === 0 && seen.size > 20 && pic.pictures.length === v.samples.count, `${tag}: the picture is S-SCENE's frame at ${v.width} x ${v.height}: ${off} places more than ${CODED} off, ${seen.size} values`);
        const fnode = s.storage.fnode(1);
        ok(s.storage.next_file === 2 && fnode?.folder === 100 && fnode.number === 1, `${tag}: the DCF database's first file ${JSON.stringify(fnode)}, the next number ${s.storage.next_file}`);
        ok(left1 <= left0, `${tag}: the time left ${left0} in the standby before, ${left1} after`);
        if (MODEL === 'E143') {
          const at = lab.alloc(new Uint8Array(1024), 8), u8 = (o) => sim.read(at + o, 1)[0];
          sim.write(at, Buffer.from('C:\\DCIM\\100OMSYS\\P1010001.MOV\0', 'latin1'));
          const rc = lab.call(PARSER, { a0: at }, null, null, 200000000).d0 & 0xFFFF;
          s.settle('test: the parser');
          ok(rc === 0 && u8(72) === 60 && sim.u32(at + 76) === v.samples.count && sim.u32(at + 96) === 48000 && Buffer.from(sim.read(at + 112, 19)).toString('latin1') === 'S0095\0\0\0om-emu E143',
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
        // (the sound IC's input gain is E143's level; E147's is 0.75 dB below it at the same setting, 4.5.9)
        const TONE = [1000, 440], LEVEL = [-12, -20], GAIN = MODEL === 'E147' ? -0.75 : 0;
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
        ok(heard2.length === 2 && heard2.every(({ peak, part }, ch) => Math.abs(peak / (32767 * 10 ** ((LEVEL[ch] + GAIN) / 20)) - 1) < 0.01 && part > 0.99) && Math.abs(secondsOf(a2) - secondsOf(v2)) < 1e-3 && v2.samples.count === whole(sec2, m2.fps),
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
        const press = (k, ms) => { key(k, 'down'); idle(100); key(k, 'up'); idle(ms); return s.status().gui_name; }, menu = press('ok', 1500), v = sim.m.devices.vdec, states = [press('ok', 500)];
        for (let i = 0; i < 120 && !(states.length > 1 && states.at(-1) === MOVIE); i++) { idle(50); const g = s.status().gui_name; if (g !== states.at(-1)) states.push(g); }
        ok(menu === MENU && states.includes('SS_PLAY_MOVIE_SLIDE/ID_ST_PLAY_MOVIE') && states.at(-1) === MOVIE && !v.refused && v.jobs === 1 && v.pictures > 60, `${tag}: OK, then Play Movie on the lab's own file: ${menu}, ${states}, ${v.pictures} pictures, ${JSON.stringify(v.refused)}`);
        // the time left is the card's: the lab's files are too small to take a second off it, one of a camera's size
        // does
        press('s1', 500); movie(true); idle(1000);
        const before = left(), n1 = files().length, unswell = swelled(s.storage);
        rec(1500); rec(2500); unswell();
        const f3 = files().at(-1), after = left();
        ok(files().length === n1 + 1 && f3.size > SWELL && after < before, `${tag}: the time left ${before}, after a movie of ${f3.size} bytes ${after}: ${paths()}`);
      }
    } catch (e) { ok(false, `${tag}: ${e.message.slice(0, 800)}`); }
    try { pl?.close_session(); } catch { /* stopped */ }
  }
  return { checks: t.checks, bad: t.bad };
}

// movfileOldSession's bodies: the firmware's movie parser, E143's 0x5052afc4 (the port's pairing, emu/bin/xto.mjs; D the
// three branches of its start on E144 and E118), with the path at +0 of its record
export const OLD_PARSER = {
  E144: 0x503E8B36, E148: 0x503ED63E, E139: 0x503E5D27, E134: 0x503FC3B3, E137: 0x503D23F5, E142: 0x503B7BC1, E140: 0x503C4B03, E125: 0x503EB9E4,
  E145: 0x503C26DB, E133: 0x503C19B4, E130: 0x503CD7DE, E129: 0x5039D408, E132: 0x503A03D9, E118: 0x504688D7, E120: 0x50444A52, E122: 0x50481491,
};
export const OMSYS = ['E144', 'E145', 'E148'];

export async function movfileOldSession(mutant = null) {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { movSecond, movTimecode } = await import('../src/lab/camapp.mjs');
  const tag = `${MODEL}${mutant ? `, the mutant ${mutant}` : ''}`, T = movSecond(), C = movTimecode(), dir = `DCIM/${OMSYS.includes(MODEL) ? '100OMSYS' : '100OLYMP'}/`;
  let pl = null;
  try {
    const { card } = await formatCard({ sectors: 4 * 2 ** 21 });
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, ca = s.camapp;
    if (!mutant) await soundPath(ok, lab.image, MODEL);
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); }, press = (k, ms) => { key(k, 'down'); idle(100); key(k, 'up'); idle(ms); };
    const files = () => {
      const v = openVolume((lba, n) => card.read(lba, n)), out = [];
      const walk = (d, at) => { for (const e of v.list(d)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster, `${at}${e.name}/`); else out.push({ path: at + e.name, size: e.size, data: () => v.data(e) }); } };
      walk(undefined, '');
      return out;
    };
    const paths = () => files().map((f) => f.path.replace(dir, '')).join(' '), left = () => sim.u32(T.time + 8) >>> 0;
    const still = () => { key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000); };
    idle(1500);
    for (const k of START_PROMPT[MODEL] ?? []) press(k, 600);
    if (MODEL in COUNTER_MODE) {
      lab.call(A(0x5004188B), { d0: 0xF021, d1: 0, a0: 0, a1: COUNTER_MODE[MODEL] }, null, null, 2000000);
      s.settle('test: the movie mode'); ca.pump(); idle(1000);
    }
    pl.submit({ type: 'scene', change: { liveview: true, preset: 'chart' } }); pl.tick(); idle(300);
    // (the time left of the first second: three bodies' module has none before the first REC)
    press('rec', 300);
    const left0 = left(), view = ca.movfile?.view ?? null, m = ca.movframes;
    idle(2700);
    press('rec', 1500);
    const seconds = (m.stopped - m.t0) / 1e9, frame = 1 / m.fps, used = pl.stand_ins_in_use();
    ok(left0 > 60, `${tag}: the time left in the first second ${left0} s`);
    if (mutant) {
      for (let i = 0; i < 6; i++) { press('rec', 300); press('rec', 1000); }
      ok(paths() === '' && left() === left0 && !used.includes('S-MOVFILE') && used.includes('S-MOVLEFT'), `${tag}: no file (${paths()}), the time left ${left0} then ${left()}`);
      still();
      ok(paths() === 'P1010001.JPG', `${tag}: the next still: ${paths()}`);
      return { checks: t.checks, bad: t.bad };
    }
    const list = files(), f = list[0];
    ok(list.length === 1 && f.path === `${dir}P1010001.MOV` && used.includes('S-MOVFILE') && used.includes('A-MOVPIC'), `${tag}: REC, 3 s, REC leaves ${list.map((x) => x.path)}`);
    const b = Uint8Array.from(f.data()), mov = readMov(b), of = (k) => mov.tracks.find((x) => x.type === k), v = of('vide'), a = of('soun'), c = of('tmcd');
    ok(b.length === f.size && seconds > 3 && v.samples.count === Math.floor(seconds * m.fps) && Math.abs(secondsOf(v) - seconds) <= frame, `${tag}: ${v.samples.count} frames, ${secondsOf(v).toFixed(4)} s of picture in ${seconds.toFixed(4)} s recorded`);
    ok(a?.entry.rate === 48000 && Math.abs(secondsOf(a) - seconds) <= frame && soundOf(b, a).every((x) => x === 0), `${tag}: a silence of ${a && secondsOf(a).toFixed(4)} s`);
    const first = (x, y) => new DataView(x.buffer).getUint32(y.samples.at(0)[0]);
    ok(first(b, c) === (C ? m.tc.first : 0), `${tag}: the time code from ${first(b, c)}, the module's ${JSON.stringify(m.tc)}`);
    const pic = readAvc(b, v), want = s.picture_frame(view, [v.width, v.height]), seen = new Set();
    let off = 0;
    for (let y = 0; y < v.height; y += 31) for (let x = 0; x < v.width; x += 37) { const p = pic.sample(x, y)[0]; seen.add(p); if (Math.abs(p - want[2][y][2 * x]) > CODED) off += 1; }
    ok(view !== null && off === 0 && seen.size > 20 && pic.pictures.length === v.samples.count, `${tag}: the picture is S-SCENE's frame at ${v.width} x ${v.height}: ${off} places more than ${CODED} off, ${seen.size} values`);
    const fnode = s.storage.fnode(1);
    ok(s.storage.next_file === 2 && fnode?.folder === 100 && fnode.number === 1, `${tag}: the DCF database's first file ${JSON.stringify(fnode)}, the next number ${s.storage.next_file}`);
    const at = lab.alloc(new Uint8Array(1024), 8);
    sim.write(at, Buffer.from(`C:\\${f.path.replaceAll('/', '\\')}\0`, 'latin1'));
    const rc = lab.call(OLD_PARSER[MODEL], { a0: at }, null, null, 200000000).d0 & 0xFFFF, RATE = OMSYS.includes(MODEL) ? 96 : 92;
    s.settle('test: the parser');
    const text = Buffer.from(sim.read(at + 96, 160)).toString('latin1');
    ok(rc === 0 && sim.u32(at + 72) === Math.round(m.fps) && sim.u32(at + 80) === v.samples.count && sim.u32(at + RATE) === 48000 && text.includes(`om-emu ${MODEL}`),
      `${tag}: the firmware's parser answers 0x${rc.toString(16)}: ${sim.u32(at + 72)} frames a second, ${sim.u32(at + 80)} frames, ${sim.u32(at + 92)} or ${sim.u32(at + 96)} Hz, ${JSON.stringify(text.replace(/\0+/g, ' '))}`);
    // the time left by the card's free clusters, in whole seconds of the mode's rate: a second movie, whose time
    // code goes on from the first's (Rec Run), then movies of a camera's size until
    // it is a second lower
    press('rec', 300); press('rec', 1000);
    let n = 2;
    const unswell = swelled(s.storage);
    const lefts = [left()];
    while (lefts.at(-1) >= left0 && n < 12) { press('rec', 300); press('rec', 1000); n += 1; lefts.push(left()); }
    unswell();
    ok(lefts.at(-1) < left0 && files().length === n, `${tag}: the time left ${left0}, after ${n} movies ${lefts}, ${files().length} files`);
    const second = files().find((x) => x.path.endsWith('P1010002.MOV'));
    if (C) {
      const b2 = second && Uint8Array.from(second.data()), tc2 = b2 ? first(b2, readMov(b2).tracks.find((x) => x.type === 'tmcd')) : null;
      ok(tc2 > 80, `${tag}: the second movie's time code goes on: ${tc2}`);
    }
    // a write that falls short, as on a full card
    const fileif = s.storage.fileif, before = paths();
    s.storage.fileif = function (at2, args, label) { const r = fileif.call(this, at2, args, label); return label === 'fwrite' ? r - 1 : r; };
    press('rec', 300); press('rec', 1000);
    s.storage.fileif = fileif;
    ok(paths() === before, `${tag}: a write that falls short leaves no file: ${paths()}`);
    still();
    ok(paths() === `${before} P101${String(n + 2).padStart(4, '0')}.JPG`, `${tag}: the next still: ${paths()}`);
    ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
  } catch (e) { ok(false, `${tag}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally {
    try { pl?.close_session(); } catch { /* closed */ }
  }
  return { checks: t.checks, bad: t.bad };
}

// The sound path of a recording on those bodies, as read in each body's code (D; src/fw/facts-audio.mjs movieSound): the
// sound's record in the movie module, the reader of MODE_MOVIE_RECORD_SOUND, the audio port's receive start and the
// built-in microphone's input volume; the formats' count (2: 96 kHz and 24 bits too); and the gain in dB of the
// recording level -10, by the codes the firmware's own settings gave (X): 0.75 dB a code from level 0's
export const OLD_SOUND = {
  E144: [0x50312A27, 0x50312EA5, 0x5082858B, 0x5082F3A0, 2, -30], E148: [0x50316F86, 0x50317404, 0x5082858B, 0x5082F3E2, 2, -30],
  E139: [0x5030FC2C, 0x5030FFE0, 0x507E451E, 0x507EB332, 2, -30], E134: [0x5032B22D, 0x5032B5E1, 0x50808D1E, 0x5080FAC6, 2, -30],
  E137: [0x50300989, 0x50300D3D, 0x50797D8B, 0x5079E9ED, 2, -30], E142: [0x502E6447, 0x502E67FB, 0x5073E475, 0x5074495C, 2, -15],
  E140: [0x502F486E, 0x502F4C22, 0x5073E475, 0x5074495C, 2, -15], E125: [0x5031C3FB, 0x5031C7B2, 0x5077E5EB, 0x5077B9C9, 1, -30],
  E145: [0x502F19C7, 0x502F1DC3, 0x50696C63, 0x5068B8F4, 1, -15], E133: [0x502FB3BF, 0x502FB7BD, 0x506D0432, 0x506D67B2, 1, -15],
  E130: [0x503092CF, 0x503096A6, 0x506E05A6, 0x506E68DD, 1, -15], E129: [0x502DD939, 0x502DDCD5, 0x50668AFF, 0x5065D093, 1, -15],
  E132: [0x502DFD99, 0x502E0170, 0x50668AFF, 0x5065D093, 1, -15], E118: [0x5051FBE4, 0x5051FF6A, 0x50B0A991, 0x50AFC4DE, 1, -15],
  E120: [0x504F8D98, 0x504F90E0, 0x50E64AF3, 0x50E56BA7, 1, -15], E122: [0x50530C7F, 0x50530FD6, 0x50ACBDA2, 0x50ABDE9B, 1, -15],
};
// (bin/test.mjs runs the session on one body of each form: the families, the codecs, the formats, the settings' ids)
export const OLD_SOUND_BODIES = ['E144', 'E139', 'E142', 'E145', 'E125', 'E118'];
// the rule: the places pinned; a part twice, or away
async function soundPath(ok, image, MODEL) {
  const { movieSound } = await import('../src/fw/facts-audio.mjs');
  const [record, gate, receive, volume, formats] = OLD_SOUND[MODEL], got = movieSound(image), hex = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' && x > 1e6 ? `0x${x.toString(16)}` : x));
  ok(got !== null && [got.record, got.gate, got.receive, got.level].join() === [record, gate, receive, volume].join() && got.port === 0x9BF00000 &&
    got.formats.map((f) => `${f.rate}/${f.channels}/${f.bytes}`).join() === ['48000/2/2', '96000/2/3'].slice(0, formats).join(), `${MODEL}: the sound path ${hex(got)}`);
  const changed = (edit) => { const b = image.slice(); edit(b); try { const r = movieSound(b); return r === null ? 'null' : 'found'; } catch (e) { return e.message; } }, off = (a) => a - 0x50000000, END = image.length - 0x400;
  for (const [name, at] of [['record', record], ['gate', gate], ['receive', receive], ['level', volume]]) {
    const lost = changed((b) => b.fill(0xFF, off(at), off(at) + 6)), twice = changed((b) => b.copyWithin(END, off(at) - 0x80, off(at) + 0x80));
    ok(lost === 'null' && /^movieSound: 2 .*, want one$/.test(twice), `${MODEL}: the ${name} away: ${lost}; twice: ${twice}`);
  }
}
export async function movfileOldSoundSession(more = {}) {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { BY_ID } = await import('../src/lab/play.mjs');
  let pl = null;
  try {
    const { card } = await formatCard();
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...more }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, low = OLD_SOUND[MODEL][5];
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
    const read = (id, d1 = 0) => { const v = lab.call(A(0x500417DA), { d0: id, d1, a0: 0 }, null, null, 2000000).d0 & 0xFFFF; s.settle('test: a setting'); return v; };
    const set = (id, v) => { lab.call(A(0x5004188B), { d0: id, d1: 0, a0: 0, a1: v & 0xFFFF }, null, null, 2000000); s.settle('test: a setting'); ca.pump(); idle(100); };
    const sound = (source) => { pl.submit({ type: 'sound', source }); pl.tick(); };
    // the recording level: the menu's Recording Volume where test_recvolume.mjs has its id, else the driver's own object,
    // which that setting changes with it (X on E139, E142 and E145)
    const level = (v) => {
      const id = { E142: 652, E140: 652, E130: 652, E133: 652, E145: 653, E139: 650 }[MODEL];
      if (id) { pl.run_input({ type: 'token', token: `SET:${id}=${v & 0xFF}` }); ca.pump(); idle(100); } else set(60665, v);
      ok(read(60665) << 16 >> 16 === v, `${MODEL}: the recording level ${v}: ${read(60665) << 16 >> 16}`);
    };
    let n = 0;
    // one movie: its sound track, and the recording's start and length
    const movie = () => {
      press('rec', 500);
      const m = ca.movframes;
      press('rec', 1500);
      n += 1;
      const v = openVolume((lba, k) => card.read(lba, k)), dir = v.list(v.find('DCIM')).find((e) => e.dir && /^100/.test(e.name)), f = v.list(dir).find((e) => e.name === `P10100${String(n).padStart(2, '0')}.MOV`);
      if (!f) throw new Error(`no movie ${n}: ${v.list(dir).map((e) => e.name)}`);
      const b = Uint8Array.from(v.data(f)), a = readMov(b).tracks.find((x) => x.type === 'soun');
      return { a, pcm: soundOf(b, a), t0: m.t0, seconds: (m.stopped - m.t0) / 1e9, frame: 1 / m.fps };
    };
    const TONE = [1000, 440];
    // the samples against the tone's own: the most any is off by, for levels in dB (null: silence)
    const against = ({ a, pcm, t0 }, db) => {
      const width = a.entry.bits / 8, full = 2 ** (a.entry.bits - 1) - 1, d = new DataView(pcm.buffer, pcm.byteOffset, pcm.length);
      let most = 0;
      for (let i = 0; i < pcm.length / (2 * width); i++) for (let ch = 0; ch < 2; ch++) {
        const o = (2 * i + ch) * width, x = width === 2 ? d.getInt16(o, true) : d.getInt16(o + 1, true) * 256 + d.getUint8(o);
        const want = db === null ? 0 : Math.max(-full - 1, Math.min(full, full * 10 ** (db[ch] / 20) * Math.sin(2 * Math.PI * TONE[ch] * (t0 / 1e9 + i / a.entry.rate))));
        most = Math.max(most, Math.abs(x - want));
      }
      return most;
    };
    // (16 bits: half a step of rounding; at 24 the sine's own argument, some 1e-6 of a turn at these times, is a few steps)
    const check = (what, db, rate = 48000) => {
      const x = movie(), most = against(x, db);
      ok(x.a.entry.rate === rate && x.a.entry.bits === (rate === 96000 ? 24 : 16) && x.a.entry.channels === 2 && most < (rate === 96000 ? 40 : db === null ? 0.1 : 0.6) && Math.abs(secondsOf(x.a) - x.seconds) <= x.frame,
        `${MODEL}: ${what}: ${x.a.entry.rate} Hz x ${x.a.entry.bits} bits, ${secondsOf(x.a).toFixed(4)} s of ${x.seconds.toFixed(4)}, a sample is off by up to ${most.toFixed(2)}`);
      return pl.stand_ins_in_use();
    };
    idle(1500);
    for (const k of START_PROMPT[MODEL] ?? []) press(k, 600);
    const none = check('before a sound input', null);
    const hw = s.audio_hw, source = () => (hw ? pl.status_doc.audio.sound_in : pl.status_doc.movie_sound)?.source ?? null;
    ok(!!hw === (more.audio === 'on') && !none.includes('S-SOUNDIN') && source() === null && (hw || pl.status_doc.movie_sound), `${MODEL}: before the input: ${none.filter((x) => /SOUND/.test(x))}, ${JSON.stringify(pl.status_doc.movie_sound)}`);
    sound({ tone: TONE, level: [-12, -20] });
    ok(pl.input_error == null && source()?.level.join() === '-12,-20', `${MODEL}: the input: ${pl.input_error}, ${JSON.stringify(source())}`);
    const used = check('the tone at the recording level 0', [-12, -20]);
    ok(['S-SOUNDIN', 'A-SOUNDIN-3', 'S-MOVFILE'].every((x) => used.includes(x)) && !used.includes('A-SOUNDIN-1') && !used.includes('A-SOUNDIN-2'), `${MODEL}: listed ${used.filter((x) => /SOUND|MOVFILE/.test(x))}`);
    level(-10);
    check('at the recording level -10', [-12 + low, -20 + low]);
    const jack = BY_ID.get('fw_1712');
    if (jack.status !== 'not-wired') {
      s.switch_input('fw_1712', jack.uiin[5]); idle(300);
      ok(check('with a plug in the microphone jack', [-12, -20]).includes('A-SOUNDIN-1'), `${MODEL}: A-SOUNDIN-1 is not listed`);
      s.switch_input('fw_1712', 1 - jack.uiin[5]); idle(300);
    }
    level(10);
    check('at the recording level +10', [-12 + 7.5, -20 + 7.5]);
    sound({ tone: TONE, level: [-3, -20] });
    check('past full scale', [-3 + 7.5, -20 + 7.5]);
    level(0);
    if (['E144', 'E148', 'E139', 'E134', 'E137'].includes(MODEL)) { set(7521, 1); check('at 96 kHz', [-3, -20], 96000); set(7521, 0); }
    // (five bodies refuse the property's 2 and take the setting's 0, the others the other way round)
    set(35729, 2);
    const own = read(35729) === 1;
    if (own) { pl.run_input({ type: 'token', token: 'SET:102=0' }); ca.pump(); idle(100); }
    ok(read(35729) === (own ? 0 : 2), `${MODEL}: MODE_MOVIE_RECORD_SOUND off: ${read(35729)}`);
    check('with MODE_MOVIE_RECORD_SOUND off', null);
    if (own) { pl.run_input({ type: 'token', token: 'SET:102=1' }); ca.pump(); idle(100); } else set(35729, 1);
    check('and on again', [-3, -20]);
    sound(null);
    check('after sound:off', null);
    // an image without the receive start: the input refused by name
    const image = lab.image, gone = image.slice(), at = OLD_SOUND[MODEL][2] - 0x50000000;
    let why = null;
    gone.fill(0xFF, at, at + 6);
    lab.image = gone;
    try { s.sound_input({ tone: 1000, level: -12 }); } catch (e) { why = e.message; }
    lab.image = image;
    if (hw) ok(hw.port.rxStats.starts === 0 && why === null && !s.movie_sound(), `${MODEL}: with the audio hardware the port recorded nothing in the movies (${hw.port.rxStats.starts} starts), and its input is not refused: ${why}`);
    else ok(/sound path of a movie recording is not found/.test(why) && s.movie_sound(), `${MODEL}: without the path the input is refused: ${why}`);
    ok(pl.phase === 'running', `${MODEL}: the session runs on: ${pl.phase}`);
  } catch (e) { ok(false, `${MODEL}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { try { pl?.close_session(); } catch { /* closed */ } }
  return { checks: t.checks, bad: t.bad };
}

// the pictures a second of a movie at the rate code 24, by its size: E144 has 24.00 at 4096 x 2160 alone, E148 always,
// the E118 family never (docs/model-survey.md finding 203)
const FILM = 24000 / 1001;
export const FILM_BODIES = { E144: { 1920: FILM, 4096: 24 }, E148: { 1920: 24, 4096: 24 }, E118: { 1920: FILM, 4096: FILM } };
export async function movfileFilmSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  let pl = null;
  try {
    const { card } = await formatCard();
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
    pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
    const read = (id, d1 = 0) => { const v = lab.call(A(0x500417DA), { d0: id, d1, a0: 0 }, null, null, 2000000).d0 & 0xFFFF; s.settle('test: a setting'); return v; };
    const set = (id, d1, v) => { lab.call(A(0x5004188B), { d0: id, d1, a0: 0, a1: v }, null, null, 2000000); s.settle('test: a setting'); };
    idle(1500);
    const mode = read(61473);
    let n = 0;
    for (const [code, width] of [[6, 1920], [9, 4096]]) {
      set(61537, mode, 24); set(61489, mode, code); ca.pump(); idle(500);
      press('rec', 1500); press('rec', 2000);
      n += 1;
      const v = openVolume((lba, k) => card.read(lba, k)), dir = v.list(v.find('DCIM')).find((e) => e.dir && /^100/.test(e.name)), f = v.list(dir).find((e) => e.name === `P101000${n}.MOV`);
      const mov = f && readMov(Uint8Array.from(v.data(f))), pic = mov?.tracks.find((x) => x.type === 'vide'), want = FILM_BODIES[MODEL][width], fps = pic && pic.samples.count / secondsOf(pic);
      ok(pic?.width === width && Math.abs(fps - want) < 1e-4 && Math.abs(ca.movframes.fps - want) < 1e-4, `${MODEL}: a movie at the rate code 24, ${pic?.width} wide: ${fps} pictures a second in the file, ${ca.movframes?.fps} counted, want ${want} at ${width}`);
    }
  } catch (e) { ok(false, `${MODEL}: ${(e.stack ?? String(e)).slice(0, 1200)}`); } finally { try { pl?.close_session(); } catch { /* closed */ } }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: movfileUnits, session: movfileSession, sound: movfileSoundSession, oldsound: () => movfileOldSoundSession(), oldsoundhw: () => movfileOldSoundSession({ audio: 'on' }), old: () => movfileOldSession(process.argv[3] ?? null), film: movfileFilmSession };
  const which = process.argv[2] ? [process.argv[2]] : ['units', 'session', 'sound'];
  let failed = 0;
  for (const k of which) {
    if (!parts[k]) { console.error(`test_movfile.mjs: ${k}: not units, session, sound, old, oldsound, oldsoundhw or film`); process.exit(2); }
    const r = await parts[k]();
    console.log(`a movie recording's file (${k}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
