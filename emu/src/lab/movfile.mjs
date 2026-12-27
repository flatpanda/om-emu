// A recording's .MOV file as the lab makes it (S-MOVFILE; src/lab/camapp.mjs movfile_run, docs/hle-gaps/4.3.md 4.3.81).
// On the camera the AVM movie recorder writes it from the video encoder's and the audio encoder's streams, and none of
// the three runs in the lab. The file is a QuickTime file by the format's public definition with the recording's own
// numbers: its frames, its rate, its size, its sound and its time code. Nothing in it is given as the camera's: the
// handlers, the encoder and the model name say om-emu.
// - ftyp, moov, an empty mdat, and one with the pieces: each a time code sample, pictures and their sound. The order is
//   the one both of the firmware's readers take (E143 0x5052afc4: moov before mdat; CPU 0's parser reads the first time
//   code word from the first payload word of the atom after the first mdat, 0x5052b355..0x5052b36f, and CPU 1's demuxer
//   goes on from that word to the first picture, X). Inside moov only atoms the parser knows, in 32-bit sizes
//   (0x5052b0e6, D), and mvhd's timescale is the video's (0x5052b669, D)
// - the form Play Movie's own check on CPU 1 asks for beside that (0x5175c6a7, 0x5176097b; D, docs/hle-gaps/4.8.md
//   4.8.54): ftyp's content of 16 bytes, one edit in each track, the 16-bit sound's description in version 1, the
//   timescales of MOV_RATES and the first bytes of TAGS. A file without it shows its view, and Play Movie ends in the
//   camera's warning (X)
// - the picture track (A-MOVPIC): H.264 of its smallest form: a chunk starts with an intra picture (IDR) whose
//   macroblocks are I_PCM, the frame given sample for sample (INTRA_RATE: at 4K every third chunk), and each frame
//   behind it is a picture that skips every macroblock, which repeats it. No motion is recorded: the lab has no
//   encoder. Full-range BT.601 as the frame is (src/lab/scene.mjs). Play Movie's steps, its going on after a pause and
//   its search start reading at a chunk (docs/hle-gaps/4.8.md 4.8.58): with one intra picture for the whole movie they
//   show nothing more (X)
// - the sound track: linear PCM, the bytes the audio port received
// - the two tracks' chunks take turns, each picture chunk of INTERLEAVE seconds followed by the sound of its time (I: a
//   camera's file is interleaved; its own chunks' length is not known). The demuxer reads the file by the picture's
//   chunks and brings the sound to the picture's time where one ends (E143 0x516ea950, D): what it has to skip has to
//   lie in the piece it holds, or it ends the movie with the error 0xab010003 (0x516eacc8..0x516eacf6). It counts a
//   chunk's sound in packets of 1/PACKETS s (its record's +120 samples, X: 1920 at 48000 Hz, 3840 at 96000) and does
//   not pass over what is left behind the last of them, so that it takes sound for the next picture (X, its error
//   0xab030002 from 0x516e95fd): each chunk but the last holds whole packets, as many as end by the picture's time
// - the time code track: one sample a picture chunk, right before it. Where the demuxer starts at a later chunk n it
//   takes the time code track's sample n too (D, X: its index in the record's +172) and goes on from there to the
//   pictures. With one sample for the whole movie its place reads 0 for the later ones, and it takes the file's first
//   bytes for a picture (X, its error 0xab030002, or with sound an endless search)
// - udta: the vendor atom the camera's playback asks for (0x5052b859, D), with the model name the lab's
// Pure: no node built-in, no import. Sound is given in runs, so that a long silence takes no memory.
export class MovError extends Error { constructor(m) { super(m); this.name = 'MovError'; } }
// a recording that the file's 32-bit sizes and offsets cannot hold (4 GiB: 6.2 h of sound at 48 kHz and 16 bits)
export class MovLimit extends MovError { constructor(m) { super(m); this.name = 'MovLimit'; } }
const u8 = (...v) => Uint8Array.from(v);
const u16 = (v) => u8(v >>> 8 & 255, v & 255);
const u32 = (v) => { if (Number.isInteger(v) && v > 0xFFFFFFFF) throw new MovLimit(`${v} does not fit the file's 32 bits`); if (!Number.isInteger(v) || v < 0) throw new MovError(`${v} does not fit 32 bits`); return u8(v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255); };
const str = (t) => Uint8Array.from(t, (c) => c.charCodeAt(0));
const zeros = (n) => new Uint8Array(n);
const joined = (parts) => {                    // (a list, not arguments: one part for each frame of a long recording overflows the stack)
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const cat = (...parts) => joined(parts);
const atom = (type, ...parts) => { const b = cat(...parts); return cat(u32(b.length + 8), str(type), b); };
const f64 = (v) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return b; };
const padded = (text, n) => { const b = zeros(n); b.set(str(text).subarray(0, n)); return b; };

// ---- H.264 (ITU-T H.264 7.3; the clauses in brackets)
class Bits {
  constructor() { this.out = []; this.acc = 0; this.n = 0; }
  u(v, n) { for (let i = n - 1; i >= 0; i--) { this.acc = this.acc << 1 | Math.floor(v / 2 ** i) % 2; if (++this.n === 8) { this.out.push(this.acc); this.acc = 0; this.n = 0; } } return this; }
  ue(v) { const n = 31 - Math.clz32(v + 1); return this.u(0, n).u(v + 1, n + 1); }            // [9.1]
  zero_align() { while (this.n) this.u(0, 1); return this; }
  trail() { return this.u(1, 1).zero_align(); }                                                // [7.3.2.11]
  bytes() { if (this.n) throw new MovError('the bits do not end on a byte'); return Uint8Array.from(this.out); }
}
// emulation prevention [7.4.1.1]: a 3 before a byte 0..3 that follows two zeros
const escaped = (b) => { const o = []; let z = 0; for (const v of b) { if (z >= 2 && v <= 3) { o.push(3); z = 0; } o.push(v); z = v ? 0 : z + 1; } return Uint8Array.from(o); };
const LEVEL = 52, FRAME_NUM_BITS = 16;                                                         // level 5.2 [A.3.1]: 4096 x 2160 at 60 a second
export const spsOf = ([w, h], timescale, delta) => {
  const mw = Math.ceil(w / 16), mh = Math.ceil(h / 16), below = mh * 16 - h;
  if (w % 16) throw new MovError(`a picture ${w} wide is not whole macroblocks`);
  const b = new Bits();
  b.u(0x67, 8).u(66, 8).u(0xC0, 8).u(LEVEL, 8).ue(0);                                          // Constrained Baseline
  b.ue(FRAME_NUM_BITS - 4).ue(2).ue(1).u(0, 1);                                                // picture order as decoded, one reference
  b.ue(mw - 1).ue(mh - 1).u(1, 1).u(1, 1);
  if (below) b.u(1, 1).ue(0).ue(0).ue(0).ue(below / 2); else b.u(0, 1);                         // (1080 of 1088 lines)
  b.u(1, 1).u(1, 1).u(1, 8).u(0, 1);                                                           // VUI [E.1]: square samples, no overscan
  b.u(1, 1).u(5, 3).u(1, 1).u(1, 1).u(2, 8).u(2, 8).u(6, 8).u(0, 1);                            // full range, matrix BT.601, primaries and transfer not said
  b.u(1, 1).u(delta, 32).u(2 * timescale, 32).u(1, 1).u(0, 4);                                  // the frame rate, no HRD, no pic_struct, no restriction
  return escaped(b.trail().bytes());
};
export const PPS = new Bits().u(0x68, 8).ue(0).ue(0).u(0, 2).ue(0).ue(0).ue(0).u(0, 3).ue(0).ue(0).ue(0).u(1, 1).u(0, 2).trail().bytes();
const nal = (b) => cat(u32(b.length), b);
// The intra picture of a frame [w, h, rows], rows as S-SCENE's (a line's bytes Y Cb Y Cr ...): each macroblock
// mb_type 25 (I_PCM), zero bits to the byte, its 256 + 64 + 64 samples. A sample 0 is written 1, so that no emulation
// prevention is needed; the chroma of two lines is their mean. id: idr_pic_id, not the one of the IDR picture before
// [7.4.3]
export function pcmPicture([w, h, rows], id = 0) {
  const mw = w / 16, mh = Math.ceil(h / 16);
  const head = new Bits().u(0x65, 8).ue(0).ue(7).ue(0).u(0, FRAME_NUM_BITS).ue(id).u(0, 2).ue(0).ue(1);   // slice header [7.3.3]: no deblocking
  head.ue(25).zero_align();
  const first = escaped(head.bytes()), out = new Uint8Array(4 + first.length + mw * mh * 386 - 2 + 1);
  out.set(first, 4);
  let o = 4 + first.length;
  const line = (y) => rows[Math.min(y, h - 1)];
  for (let my = 0; my < mh; my++) for (let mx = 0; mx < mw; mx++) {
    if (mx || my) { out[o] = 0x0D; o += 2; }                                                   // ue(25) = 000011010, 7 zero bits
    for (let y = 0; y < 16; y++) { const r = line(my * 16 + y); for (let x = 0, i = mx * 32; x < 16; x++, i += 2) out[o++] = r[i] || 1; }
    for (const c of [1, 3]) for (let y = 0; y < 16; y += 2) {
      const a = line(my * 16 + y), b = line(my * 16 + y + 1);
      for (let x = 0, i = mx * 32 + c; x < 8; x++, i += 4) out[o++] = (a[i] + b[i] + 1) >> 1 || 1;
    }
  }
  out[o++] = 0x80;                                                                             // rbsp_trailing_bits
  if (o !== out.length) throw new MovError(`the intra picture is ${o} bytes, not ${out.length}`);
  out.set(u32(o - 4), 0);
  return out;
}
// Picture n behind an intra picture (from 1): every macroblock skipped, the reference shown again
export const skipPicture = (n, [w, h]) => nal(escaped(new Bits().u(0x41, 8).ue(0).ue(5).ue(0).u(n % 2 ** FRAME_NUM_BITS, FRAME_NUM_BITS)
  .u(0, 1).u(0, 1).u(0, 1).ue(0).ue(1).ue(Math.ceil(w / 16) * Math.ceil(h / 16)).trail().bytes()));

// ---- the container (QuickTime File Format)
const MATRIX = cat(u32(0x10000), zeros(12), u32(0x10000), zeros(12), u32(0x40000000));
const EPOCH_1904 = 2082844800;
const NAME = 'om-emu S-MOVFILE';
const hdlr = (kind, type) => { const n = str(NAME); return atom('hdlr', zeros(4), str(kind), str(type), zeros(12), u8(n.length), n); };
const DINF = atom('dinf', atom('dref', zeros(4), u32(1), atom('alis', u32(1))));
// (stts: rows of [samples, a sample's time]; chunks: [offset, samples] of each; stsc has a row where the number of
// samples changes)
const stbl = (entry, stts, stsz, chunks, extra = zeros(0)) => {
  const runs = chunks.map(([, n], i) => [i + 1, n]).filter(([i, n]) => i === 1 || n !== chunks[i - 2][1]);
  return atom('stbl', atom('stsd', zeros(4), u32(1), entry), atom('stts', zeros(4), u32(stts.length), joined(stts.map(([n, t]) => cat(u32(n), u32(t))))), extra,
    atom('stsc', zeros(4), joined([u32(runs.length), ...runs.map(([i, n]) => cat(u32(i), u32(n), u32(1)))])), atom('stsz', zeros(4), stsz), atom('stco', zeros(4), joined([u32(chunks.length), ...chunks.map(([at]) => u32(at))])));
};
const track = (id, date, movieTime, size, volume, scale, time, type, media, table) => atom('trak',
  atom('tkhd', u32(0xF), u32(date), u32(date), u32(id), u32(0), u32(movieTime), zeros(8), u16(0), u16(0), u16(volume), u16(0), MATRIX, u32(size[0] * 65536), u32(size[1] * 65536)),
  atom('edts', atom('elst', zeros(4), u32(1), u32(movieTime), u32(0), u32(0x10000))),            // one edit: the whole track from its start
  atom('mdia', atom('mdhd', u32(0), u32(date), u32(date), u32(scale), u32(time), u16(0), u16(0)), hdlr('mhlr', type), atom('minf', media, hdlr('dhlr', 'alis'), DINF, table)));
const gmin = atom('gmin', zeros(4), u16(0x40), u16(0x8000), u16(0x8000), u16(0x8000), u16(0), u16(0));
// The rates of the movie: code (the movie module's, src/lab/camapp.mjs MOVFRAMES_E143) -> [timescale, a frame's time,
// the whole frames a time code second counts (the time code library's, E143 0x50532b34: half of 50 and 60; D), udta's
// rate code (0x5052b859's table, D)]. The timescale is 90000, 180000 or 360000 and the frame's time the rate code's, as
// CPU 1's check wants them (0x5176097b, D)
export const MOV_RATES = { 23: [360000, 15015, 24, 1], 24: [360000, 15000, 24, 2], 25: [90000, 3600, 25, 3], 30: [90000, 3003, 30, 4], 50: [180000, 3600, 25, 6], 60: [180000, 3003, 30, 7] };
// TAGS's sound byte codes (the demuxer's open 0x516e488e, D): the rate, the channels, the bit rate
const SOUND_RATES = { 44100: 1, 48000: 2, 96000: 3, 192000: 4 }, SOUND_CHANNELS = { 1: 1, 2: 2, 6: 3 }, SOUND_BITRATES = { 1536000: 18, 3072000: 19, 4608000: 20 };
// udta's TAGS, by the offsets the parser reads (E143 0x5052b859..0x5052bf9f, D): the rate's code, prms with the
// version, the model name (the lab's), the halfword the camera's playback takes (0x518c4bdb: 0xff05 or 0x0105; what it
// means, ?) and two dates, then the two small JPEGs. Before them what CPU 1 reads (0x5175e18c..0x5175e227, D): + 4
// class 3 (H.264) and a 2, + 5 the rate's code and the picture's kind (1 for 4:3, else 2), + 6 and + 8 its size, + 10
// linear PCM and the sound's rate, + 11 its channels and bit rate (both 0 without sound, I). The fields not read are 0
const PRMS = 512;
function vendor(rate, [w, h], sound, model, date, thumb, screen) {
  const p = zeros(PRMS);
  p.set(padded(model, 23), 44);
  p.set(u16(0x0105), 129);
  for (const at of [131, 157]) p.set(padded(date, 25), at);
  const tags = zeros(12);
  tags.set([0x32, rate << 4 | (3 * w === 4 * h ? 1 : 2), ...u16(w), ...u16(h)], 4);
  if (sound) {
    const codes = [SOUND_RATES[sound.rate], SOUND_CHANNELS[sound.channels], SOUND_BITRATES[8 * sound.rate * sound.channels * sound.bytes]];
    if (codes.includes(undefined)) throw new MovError(`TAGS has no code for a sound of ${sound.channels} channels, ${8 * sound.bytes} bits at ${sound.rate}`);
    tags.set([2 << 4 | codes[0], codes[1] << 5 | codes[2]], 10);
  }
  return atom('udta', atom('TAGS', tags, atom('OLYM', atom('prms', p), atom('thmb', u16(thumb.size[0]), u16(thumb.size[1]), u32(thumb.jpeg.length), thumb.jpeg), atom('scrn', u16(0), u32(screen.jpeg.length), screen.jpeg))));
}
// The start's time code, seconds of the day and a frame, as a time code track's frame count: drop frame leaves out 2
// numbers each minute but every tenth (as the library's own count does, 0x5053266e: 17982 frames in ten minutes; D)
export function tcFrames(seconds, frame, nominal, drop) {
  const min = Math.floor(seconds / 60);
  return seconds * nominal + frame - (drop ? 2 * (min - Math.floor(min / 10)) : 0);
}
// seconds of picture in a chunk (QuickTime's own usual length, I). The demuxer refuses a file with sound at 0.8 s (X,
// docs/hle-gaps/4.8.md 4.8.58)
const INTERLEAVE = 0.5;
// Bytes of intra pictures in a second of movie, and in a file (the lab's own limits): a chunk goes without one where
// they would be more, but one chunk in GAP has one until they are INTRA_FULL. With sound the player does not get over a
// gap of 2.5 s between two of them: a step in a pause is never answered, nor is any key behind it, and a search turned
// round stops the session; 2.08 s is no matter, and neither is the sound's rate (X, docs/hle-gaps/4.8.md 4.8.58). At 4K
// they are 12 MB each: with one every second at 60 pictures a second, or every half second at 50, the sound port runs
// dry at the start of the play and the firmware's audio watchdog asks for a reset (X; core 1 is busy with the pictures
// then, I). With one every 1.5 s it does not (X)
const INTRA_RATE = 10e6, INTRA_MOST = 64 * 2 ** 20, GAP = 4, INTRA_FULL = 256 * 2 ** 20;
const PACKETS = 25;                              // the demuxer's packets of linear PCM in a second (X)
const lengthOf = (runs) => runs.reduce((n, r) => n + (typeof r === 'number' ? r : r.length), 0);
// A reader of runs in order: take(n) the next n bytes, in runs
const reader = (runs) => {
  let i = 0, at = 0;
  return (n) => {
    const out = [];
    while (n > 0) {
      const r = runs[i], len = typeof r === 'number' ? r : r.length, m = Math.min(n, len - at);
      if (m) out.push(typeof r === 'number' ? m : r.subarray(at, at + m));
      n -= m; at += m;
      if (at === len) { i += 1; at = 0; }
    }
    return out;
  };
};
// The file: { code, frames, frame: [w, h, rows], later: the frames the chunks behind the first take turns with (none:
// the first in each), sound: null or { rate, channels, bytes, runs: [bytes, or a count of zeros, ...] }, tc: { seconds,
// frame, drop, first (the count itself, or null) }, clock: [year, month, day, hour, minute, second], model, thumb and
// screen: { size, jpeg } }. Returns { size, runs } (runs as the sound's), with its tracks' numbers
export function movFile({ code, frames, frame, later = [], sound, tc, clock, model, thumb, screen }) {
  const rate = MOV_RATES[code];
  if (!rate) throw new MovError(`rate code ${code} is none of ${Object.keys(MOV_RATES)}`);
  if (!(Number.isInteger(frames) && frames > 0)) throw new MovError(`${frames} frames`);
  const [scale, delta, nominal, udta] = rate, size = [frame[0], frame[1]], time = frames * delta;   // (time: the picture's length)
  const date = Math.floor(Date.UTC(clock[0], clock[1] - 1, ...clock.slice(2)) / 1000) + EPOCH_1904;
  const sps = spsOf(size, scale, delta), views = [frame, ...later], made = new Map();
  if (views.some((v) => v[0] !== size[0] || v[1] !== size[1])) throw new MovError('the frames are not of one size');
  // (chunk k's; the chunks with the same one share its bytes)
  const intraOf = (k) => { const v = k % views.length, key = 2 * v + k % 2; if (!made.has(key)) made.set(key, pcmPicture(views[v], k % 2)); return made.get(key); };
  const slen = sound ? lengthOf(sound.runs) : 0, unit = sound ? sound.channels * sound.bytes : 1;
  if (slen % unit) throw new MovError(`${slen} bytes of sound are not whole samples of ${unit} bytes`);
  const samples = slen / unit, heard = sound ? Math.round(samples / sound.rate * scale) : 0, drop = !!tc.drop;
  if (drop && nominal !== 30) throw new MovError(`a drop frame time code at rate code ${code}`);
  // the chunks: each picture chunk's frames from.., its bytes, and the samples of sound up to its end (the last one's:
  // all)
  const most = Math.max(1, Math.round(INTERLEAVE * scale / delta)), parts = [], next = sound ? reader(sound.runs) : null;
  // (every: chunks from one with an intra picture to the next. skips: n pictures behind an intra one, the from-th on)
  const bytes = intraOf(0).length, within = (limit) => Math.ceil(Math.ceil(frames / most) / Math.max(1, Math.floor(limit / bytes)));
  const every = Math.max(Math.ceil(bytes / (INTRA_RATE * INTERLEAVE)), Math.min(GAP, within(INTRA_MOST)), within(INTRA_FULL));
  const skipped = Array.from({ length: Math.min(frames, every * most) - 1 }, (_, i) => skipPicture(i + 1, size)), skips = (from, n) => skipped.slice(from - 1, from - 1 + n);
  for (let from = 0, done = 0; from < frames; from += most) {
    const to = Math.min(frames, from + most), k = parts.length % every, tail = k ? skips(k * most, to - from) : skips(1, to - from - 1);
    const pictures = [...(k ? [] : [intraOf(parts.length / every)]), ...tail];
    const until = !sound ? 0 : to === frames ? samples : Math.min(samples, Math.floor(to * delta * PACKETS / scale) * sound.rate / PACKETS);
    parts.push({ from, frames: to - from, intra: k === 0, pictures: pictures.length > 1 ? [...(k ? [] : [pictures[0]]), joined(tail)] : pictures, sizes: pictures.map((b) => b.length), samples: until - done, sound: until > done ? next((until - done) * unit) : [] });
    done = until;
  }
  const start = tc.first ?? tcFrames(tc.seconds, tc.frame, nominal, drop), day = tcFrames(86400, 0, nominal, drop);
  // (each part's time code sample lasts as long as its pictures; `each`: the pictures a time code counts as one)
  const rest = parts.at(-1).frames, full = rest === most ? parts.length : parts.length - 1, codeTimes = [[full, most * delta], [parts.length - full, rest * delta]].filter(([n]) => n);
  const each = Math.round(scale / delta / nominal);
  const avc1 = atom('avc1', zeros(6), u16(1), zeros(16), u16(size[0]), u16(size[1]), u32(0x480000), u32(0x480000), u32(0), u16(1), u8(NAME.length), padded(NAME, 31), u16(24), u16(0xFFFF),
    atom('avcC', u8(1, 66, 0xC0, LEVEL, 0xFF, 0xE1), u16(sps.length), sps, u8(1), u16(PPS.length), PPS));
  const sample = () => {
    if (sound.bytes === 2 && sound.rate < 65536) return atom('sowt', zeros(6), u16(1), u16(1), zeros(6), u16(sound.channels), u16(16), zeros(4), u32(sound.rate * 65536),
      u32(1), u32(sound.bytes), u32(unit), u32(sound.bytes));                                  // (version 1: a packet's samples, its bytes, a frame's, a sample's)
    return atom('lpcm', zeros(6), u16(1), u16(2), zeros(6), u16(3), u16(16), u16(0xFFFE), u16(0), u32(65536), u32(72), f64(sound.rate), u32(sound.channels), u32(127 * 2 ** 24), u32(8 * sound.bytes),
      u32(0xC), u32(unit), u32(1));                                                            // signed whole numbers, packed, low byte first
  };
  const tmcd = atom('tmcd', zeros(6), u16(1), u32(0), u32(drop ? 1 : 0), u32(scale), u32(each * delta), u8(nominal, 0));
  const style = atom('tcmi', zeros(4), zeros(4), u16(12), u16(0), zeros(6), u16(0xFFFF), u16(0xFFFF), u16(0xFFFF), u8(0));
  const ftyp = atom('ftyp', str('qt  '), u32(0), str('qt  '), u32(0));
  const dated = `${String(clock[0]).padStart(4, '0')}:${clock.slice(1, 3).map((v) => String(v).padStart(2, '0')).join(':')} ${clock.slice(3).map((v) => String(v).padStart(2, '0')).join(':')}`;
  // (at: the first of the second mdat's bytes; each part's time code, pictures and sound lie one behind the other)
  const chunksAt = (at) => {
    const codes = [], video = [], heard = [];
    let o = at;
    for (const p of parts) { codes.push([o, 1]); o += 4; video.push([o, p.frames]); o += lengthOf(p.pictures); if (p.samples) heard.push([o, p.samples]); o += p.samples * unit; }
    return { codes, video, heard: heard.length ? heard : [[o, 0]], end: o };
  };
  const syncs = parts.filter((p) => p.intra);
  const pictureSizes = joined([u32(0), u32(frames), ...parts.flatMap((p) => p.sizes.map((n) => u32(n)))]);
  const moov = (at, c = chunksAt(at)) => atom('moov',
    atom('mvhd', u32(0), u32(date), u32(date), u32(scale), u32(Math.max(time, heard)), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(sound ? 4 : 3)),
    track(1, date, time, size, 0, scale, time, 'vide', atom('vmhd', u32(1), zeros(8)), stbl(avc1, [[frames, delta]], pictureSizes, c.video, atom('stss', zeros(4), u32(syncs.length), joined(syncs.map((p) => u32(p.from + 1)))))),
    ...(sound ? [track(2, date, heard, [0, 0], 0x100, sound.rate, samples, 'soun', atom('smhd', zeros(8)), stbl(sample(), [[samples, 1]], cat(u32(unit), u32(samples)), c.heard))] : []),
    track(sound ? 3 : 2, date, time, [0, 0], 0, scale, time, 'tmcd', atom('gmhd', gmin, atom('tmcd', style)), stbl(tmcd, codeTimes, cat(u32(4), u32(parts.length)), c.codes)),
    vendor(udta, size, sound, model, dated, thumb, screen));
  const at = ftyp.length + moov(0).length + 16, head = cat(ftyp, moov(at), atom('mdat'), u32(chunksAt(at).end - at + 8), str('mdat'));
  const runs = [head, ...parts.flatMap((p) => [u32((start + Math.floor(p.from / each)) % day), ...p.pictures, ...p.sound])];
  const whole = lengthOf(runs);
  u32(whole);                                                                                  // (the file system's size word too)
  return { size: whole, runs, video: { size, frames, scale, delta }, sound: sound ? { rate: sound.rate, channels: sound.channels, bytes: sound.bytes, samples } : null, start };
}
// The runs in pieces of n bytes (the last shorter)
export function* pieces(runs, n) {
  let out = new Uint8Array(n), k = 0;
  for (const r of runs) {
    const len = typeof r === 'number' ? r : r.length;
    for (let i = 0; i < len;) {
      const m = Math.min(n - k, len - i);
      if (typeof r !== 'number') out.set(r.subarray(i, i + m), k);
      k += m; i += m;
      if (k === n) { yield out; out = new Uint8Array(n); k = 0; }
    }
  }
  if (k) yield out.subarray(0, k);
}
