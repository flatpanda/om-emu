// A recording's .MOV file as the lab makes it (S-MOVFILE; src/lab/camapp.mjs movfile_run, docs/hle-gaps/4.3.md 4.3.81).
// On the camera the AVM movie recorder writes it from the video encoder's and the audio encoder's streams, and none of
// the three runs in the lab. The file is a QuickTime file by the format's public definition with the recording's own
// numbers: its frames, its rate, its size, its sound and its time code. Nothing in it is given as the camera's: the
// handlers and the encoder say om-emu, and so does the model name behind the body's type code.
// - ftyp, moov, a free atom up to HEAD_ALIGN and one mdat to the end of the file: chunk by chunk the time codes of its
//   pictures, the pictures and their sound. The mdat's size word is 0, "to the end of the file" in the format: the
//   camera's own muxer leaves it 0 (E143: cleared at 0x516f37b8, written at 0x516f3bcc, no other writer found; D), CPU
//   0's parser takes the first time code from the word at the mdat's start + its size + 8 (0x5052b355..0x5052b36f, D),
//   which is the first of the data only with 0 (X: with the true size the view shows 00:00:00:00), and the movie
//   editor copies the 8 bytes as they are into a trimmed file of another length (0x518dc590, D). moov lies before it
//   (0x5052afc4). Inside moov only atoms the parser knows, in 32-bit sizes (0x5052b0e6, D), and mvhd's timescale is the
//   video's (0x5052b669, D)
// - the form Play Movie's own check on CPU 1 asks for beside that (0x5175c6a7, 0x5176097b; D, docs/hle-gaps/4.8.md
//   4.8.54): ftyp's content of 16 bytes, one edit in each track, the 16-bit sound's description in version 1, the
//   timescales of MOV_RATES and the first bytes of TAGS. A file without it shows its view, and Play Movie ends in the
//   camera's warning (X)
// - the picture track (A-MOVPIC): H.264: a chunk starts with an intra picture (IDR) of the frame given, coded at the
//   quantizer QP (src/lab/h264enc.mjs; coarser in a long movie, and only in every second or fourth chunk where the
//   coarsest are too many bytes, INTRA), and each frame behind it is a picture that skips every macroblock, which
//   repeats it. No motion is recorded: the lab's encoder has none.
//   Full-range BT.601 as the frame is (src/lab/scene.mjs). Play Movie's steps, its going on after a pause and its
//   search start reading at a chunk (docs/hle-gaps/4.8.md 4.8.58): with one intra picture for the whole movie they show
//   nothing more (X)
// - the sound track: linear PCM, the bytes the audio port received
// - the two tracks' chunks take turns, each picture chunk (CHUNK_PICTURES) followed by the sound of its time. The
//   demuxer reads the file by the picture's chunks and brings the sound to the picture's time where one ends (E143
//   0x516ea950, D): what it has to skip has to lie in the piece it holds, or it ends the movie with the error
//   0xab010003 (0x516eacc8..0x516eacf6). It counts a chunk's sound in packets of 1/PACKETS s (its record's +120
//   samples, X: 1920 at 48000 Hz, 3840 at 96000) and does not pass over what is left behind the last of them, so
//   that it takes sound for the next picture (X, its error 0xab030002 from 0x516e95fd): each chunk but the last
//   holds whole packets, as many as end by the picture's time
// - the time code track: a chunk right before each picture chunk, one sample a picture (CHUNK_PICTURES). Where the
//   demuxer starts at a later chunk n it takes the time code track's chunk n too (D, X: its index in the record's +172)
//   and goes on from there to the pictures. With one sample for the whole movie its place reads 0 for the later ones,
//   and it takes the file's first bytes for a picture (X, its error 0xab030002, or with sound an endless search)
// - udta: the vendor atom the camera's playback asks for (0x5052b859, D), with the model name the caller gives
// - what Movie Edit's trim asks for beside that (docs/hle-gaps/4.8.md 4.8.59): stbl's atoms in the order of the
//   editor's list (its strings from 0x51967c76: stsd, stts, ctts, stsc, stsz, stco, co64, stss, sdtp; with stss before
//   stsc it finds none of the later ones, X), the vendor atom's type and size (vendor), and whole chunks (wholeChunks)
// Pure: no node built-in. Sound is given in runs, so that a long silence takes no memory.
import { Bits, FRAME_NUM_BITS, LEVEL, escaped } from '../dev/h264enc.mjs';
import { intraPicture, withId } from './h264enc.mjs';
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

// ---- H.264 (ITU-T H.264 7.3; the clauses in brackets; the bit writer is src/dev/h264enc.mjs's)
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
// The intra picture of a frame [w, h, rows], rows as S-SCENE's (a line's bytes Y Cb Y Cr ...), as the file's sample:
// its NAL unit behind its length. id: idr_pic_id, 1 or 2, not the one of the IDR picture before [7.4.3]
export const codedPicture = (frame, qp = QP) => intraPicture(frame, qp, FRAME_NUM_BITS).unit;
export const idrPicture = (unit, id = 1) => nal(withId(unit, id, FRAME_NUM_BITS));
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
const stbl = (entry, stts, stsz, chunks, sync = zeros(0)) => {
  const runs = chunks.map(([, n], i) => [i + 1, n]).filter(([i, n]) => i === 1 || n !== chunks[i - 2][1]);
  return atom('stbl', atom('stsd', zeros(4), u32(1), entry), atom('stts', zeros(4), u32(stts.length), joined(stts.map(([n, t]) => cat(u32(n), u32(t))))),
    atom('stsc', zeros(4), joined([u32(runs.length), ...runs.map(([i, n]) => cat(u32(i), u32(n), u32(1)))])), atom('stsz', zeros(4), stsz), atom('stco', zeros(4), joined([u32(chunks.length), ...chunks.map(([at]) => u32(at))])), sync);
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
// version, the model name (its first 8 bytes the body's type code for Movie Edit, 0x50c3816b, D X), the halfword the
// camera's playback takes (0x518c4bdb: 0xff05 or 0x0105; what it means, ?) and two dates, then the two small JPEGs.
// The vendor atom's type and prms's size, its head counted, are the body's (movieVendor, src/fw/facts-movfile.mjs): the
// editor copies TAGS up to the first JPEG by a fixed size, 561 bytes on E143, 8 + 12 + 8 + 517 + 16 (0x518dc491, D),
// and with a prms of 520 the new file's JPEGs lie 3 bytes too early (X). Before them what CPU 1 reads
// (0x5175e18c..0x5175e227, D): + 4 class 3 (H.264) and a 2, + 5 the rate's code and the picture's kind (1 for 4:3, else
// 2), + 6 and + 8 its size, + 10 linear PCM and the sound's rate, + 11 its channels and bit rate (both 0 without sound,
// I). The fields not read are 0
function vendor({ maker, prms }, rate, [w, h], sound, model, date, thumb, screen) {
  const p = zeros(prms - 8);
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
  return atom('udta', atom('TAGS', tags, atom(maker, atom('prms', p), atom('thmb', u16(thumb.size[0]), u16(thumb.size[1]), u32(thumb.jpeg.length), thumb.jpeg), atom('scrn', u16(0), u32(screen.jpeg.length), screen.jpeg))));
}
// The start's time code, seconds of the day and a frame, as a time code track's frame count: drop frame leaves out 2
// numbers each minute but every tenth (as the library's own count does, 0x5053266e: 17982 frames in ten minutes; D)
export function tcFrames(seconds, frame, nominal, drop) {
  const min = Math.floor(seconds / 60);
  return seconds * nominal + frame - (drop ? 2 * (min - Math.floor(min / 10)) : 0);
}
// The pictures in a chunk by the rate's code, about half a second: the camera's own, for Movie Edit's trim takes them
// from this table and no other number from the file (E143 0x518dae0c..0x518daea8, D): it adds up the pictures' sizes by
// so many, and gives a chunk of the time code track so many samples of the size stsz names (0x518db049): one a picture.
// With 25 pictures at 50 a second the player warns at the trimmed file (X). The demuxer refuses a file with sound at
// 0.8 s (X, docs/hle-gaps/4.8.md 4.8.58)
export const CHUNK_PICTURES = { 23: 12, 24: 12, 25: 12, 30: 15, 50: 24, 60: 30 };
// The frames of a recording that fill whole chunks (all, if they do not fill one). The camera's movies have whole ones
// (I): the editor's table gives a shorter last chunk no pictures (0x518db021, D), a trimmed file keeps the second row
// of stsc a shorter one needs, and the player warns at it (X); and the least frames the recorder keeps a movie from are
// two chunks and 3 at each rate (27, 33, 51, 63; 0x5052d47a, D)
export const wholeChunks = (code, frames) => Math.floor(frames / CHUNK_PICTURES[code]) * CHUNK_PICTURES[code] || frames;
// The intra pictures: each chunk has one, for on from a step the player goes from chunk to chunk that has (X, 4.8.59).
// QP: their quantizer; a coarser one, by QP_STEP, for a picture of more than INTRA_BYTES, up to QP_LONG where they are
// more than INTRA_GOAL together, and up to QP_MOST where they are more than INTRA_FULL. Only a movie whose pictures at
// QP_MOST are more than that has a gap, INTRA: [chunks from one to the next, the most bytes of them in a file]: at most
// 2 s, for with sound the player does not get over a gap of 2.5 s (X, docs/hle-gaps/4.8.md 4.8.58, 4.8.59). A gap is
// the last resort, for Movie Edit's trim cuts at any chunk: where the end kept starts at one without an intra picture,
// the new file starts with pictures that repeat none, and Play Movie shows nothing of them, or no file appears (X,
// 4.8.59). All the lab's own limits (I: a camera's encoder has a bit rate)
const INTRA_BYTES = 2 * 2 ** 20, INTRA_GOAL = 96 * 2 ** 20, INTRA_FULL = 2 ** 30, INTRA = [[1, INTRA_FULL], [2, 1.5 * 2 ** 30], [4, Infinity]], QP = 22, QP_STEP = 4, QP_LONG = 38, QP_MOST = 50;
// The data start at a multiple of it: the camera's muxer fills up ftyp, moov and mdat's 8 bytes so with a free atom
// (E143 0x516f2e80, 0x516f3272..0x516f3286, D), and so does the movie editor (0x518dba06, D). The editor loads that
// head (0x518d904a, D) and lays its own tables right behind it, at whatever address that is (0x518e7c0f, D): one not of
// whole words ends in a fault (X, the store at 0x518dafb0)
const HEAD_ALIGN = 32768;
const PACKETS = 25;                              // the demuxer's packets of linear PCM in a second (X)
const lengthOf = (runs) => runs.reduce((n, r) => n + (typeof r === 'number' ? r : r.length), 0);
// A reader of runs in order: take(n) the next n bytes, in runs
const reader = (runs) => {
  let i = 0, at = 0;
  return (n) => {
    const out = [];
    while (n > 0 && i < runs.length) {
      const r = runs[i], len = typeof r === 'number' ? r : r.length, m = Math.min(n, len - at);
      if (m) out.push(typeof r === 'number' ? m : r.subarray(at, at + m));
      n -= m; at += m;
      if (at === len) { i += 1; at = 0; }
    }
    return out;
  };
};
// The file: { code, frames, frame: [w, h, rows], later: the frames the chunks behind the first take turns with (none:
// the first in each), shown: or null, in later's place a function that gives chunk k's frame, for a picture that changes,
// asked for each chunk in turn (the same array where nothing changed),
// sound: null or { rate, channels, bytes, runs: [bytes, or a count of zeros, ...] }, tc: { seconds,
// frame, drop, first (the count itself, or null) }, clock: [year, month, day, hour, minute, second], model, thumb and
// screen: { size, jpeg }, vendor: { maker, prms } (src/fw/facts-movfile.mjs movieVendor; E143's if none), every: chunks
// between intra pictures (a test's; by INTRA if none) }. Returns { size, runs } (runs as the sound's), with its tracks'
// numbers; video.qp and video.every: the intra pictures' quantizer (the coarsest) and the chunks from one to the next
export function movFile({ code, frames, frame, later = [], shown = null, sound, tc, clock, model, thumb, screen, vendor: form = { maker: 'OMDS', prms: 517 }, every = null }) {
  const rate = MOV_RATES[code];
  if (!rate) throw new MovError(`rate code ${code} is none of ${Object.keys(MOV_RATES)}`);
  if (!(Number.isInteger(frames) && frames > 0)) throw new MovError(`${frames} frames`);
  const [scale, delta, nominal, udta] = rate, size = [frame[0], frame[1]], time = frames * delta;   // (time: the picture's length)
  // (S-MOVFILE, I: seconds since 1904 in 32 bits, which wrap on 2040-02-06; the camera's clock goes to 2099, and what its
  // own recorder writes then is ?. The vendor data's date string has the year whole)
  const date = (Math.floor(Date.UTC(clock[0], clock[1] - 1, ...clock.slice(2)) / 1000) + EPOCH_1904) % 2 ** 32;
  const sps = spsOf(size, scale, delta), views = [frame, ...later], made = new Map();
  if (views.some((v) => v[0] !== size[0] || v[1] !== size[1])) throw new MovError('the frames are not of one size');
  // the chunks: `most` pictures each, `every`: from one with an intra picture to the next
  const most = CHUNK_PICTURES[code], chunks = Math.ceil(frames / most);
  // (a frame's quantizer: as if every chunk had this one)
  const fitted = (f) => {
    let q = QP, unit = codedPicture(f, q);
    while (q < QP_MOST && (unit.length > INTRA_BYTES || unit.length * chunks > INTRA_FULL || (q < QP_LONG && unit.length * chunks > INTRA_GOAL))) unit = codedPicture(f, q += QP_STEP);
    return { unit, qp: q, ids: [] };
  };
  const first = fitted(frame), lit = [];
  let qp = first.qp, last = frame;
  // (shown: each chunk's picture with a quantizer of its own; only the coded ones are kept)
  if (shown) for (let k = 0; k < chunks; k++) {
    const f = shown(k);
    if (f[0] !== size[0] || f[1] !== size[1]) throw new MovError('the frames are not of one size');
    lit.push(f === last ? lit.at(-1) ?? first : fitted(f));
    last = f; qp = Math.max(qp, lit[k].qp);
  }
  const bytesOf = (n) => (shown ? lit.reduce((sum, p, k) => sum + (k % n ? 0 : p.unit.length), 0) : first.unit.length * Math.ceil(chunks / n));
  every ??= INTRA.find(([n, bytes]) => bytesOf(n) <= bytes)[0];
  // (the k-th one's; those of the same frame share its bytes)
  const coded = (v) => { if (!made.has(v)) made.set(v, v ? { unit: codedPicture(views[v], qp), ids: [] } : first); return made.get(v); };
  const intraOf = (k) => { const p = shown ? lit[k * every] : coded(k % views.length); return (p.ids[k % 2] ??= idrPicture(p.unit, 1 + k % 2)); };
  const slen = sound ? lengthOf(sound.runs) : 0, unit = sound ? sound.channels * sound.bytes : 1;
  if (slen % unit) throw new MovError(`${slen} bytes of sound are not whole samples of ${unit} bytes`);
  const samples = slen / unit, heard = sound ? Math.round(samples / sound.rate * scale) : 0, drop = !!tc.drop;
  if (drop && nominal !== 30) throw new MovError(`a drop frame time code at rate code ${code}`);
  // the chunks: each picture chunk's frames from.., its bytes, and the samples of sound up to its end (the last one's:
  // all)
  // (skips: n pictures behind an intra one, the from-th on)
  const parts = [], next = sound ? reader(sound.runs) : null;
  const skipped = Array.from({ length: Math.min(frames, every * most) - 1 }, (_, i) => skipPicture(i + 1, size)), skips = (from, n) => skipped.slice(from - 1, from - 1 + n);
  for (let from = 0, done = 0; from < frames; from += most) {
    const to = Math.min(frames, from + most), k = parts.length % every, tail = k ? skips(k * most, to - from) : skips(1, to - from - 1);
    const pictures = [...(k ? [] : [intraOf(parts.length / every)]), ...tail];
    const until = !sound ? 0 : to === frames ? samples : Math.min(samples, Math.floor(to * delta * PACKETS / scale) * sound.rate / PACKETS);
    parts.push({ from, frames: to - from, intra: k === 0, pictures: pictures.length > 1 ? [...(k ? [] : [pictures[0]]), joined(tail)] : pictures, sizes: pictures.map((b) => b.length), samples: until - done, sound: until > done ? next((until - done) * unit) : [] });
    done = until;
  }
  const start = tc.first ?? tcFrames(tc.seconds, tc.frame, nominal, drop), day = tcFrames(86400, 0, nominal, drop);
  // (`each`: the pictures a time code counts as one)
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
  // (at: the first of mdat's bytes; each part's time codes, pictures and sound lie one behind the other)
  const chunksAt = (at) => {
    const codes = [], video = [], heard = [];
    let o = at;
    for (const p of parts) { codes.push([o, p.frames]); o += 4 * p.frames; video.push([o, p.frames]); o += lengthOf(p.pictures); if (p.samples) heard.push([o, p.samples]); o += p.samples * unit; }
    return { codes, video, heard: heard.length ? heard : [[o, 0]], end: o };
  };
  const syncs = parts.filter((p) => p.intra);
  const pictureSizes = joined([u32(0), u32(frames), ...parts.flatMap((p) => p.sizes.map((n) => u32(n)))]);
  const moov = (at, c = chunksAt(at)) => atom('moov',
    atom('mvhd', u32(0), u32(date), u32(date), u32(scale), u32(Math.max(time, heard)), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(sound ? 4 : 3)),
    track(1, date, time, size, 0, scale, time, 'vide', atom('vmhd', u32(1), zeros(8)), stbl(avc1, [[frames, delta]], pictureSizes, c.video, atom('stss', zeros(4), u32(syncs.length), joined(syncs.map((p) => u32(p.from + 1)))))),
    ...(sound ? [track(2, date, heard, [0, 0], 0x100, sound.rate, samples, 'soun', atom('smhd', zeros(8)), stbl(sample(), [[samples, 1]], cat(u32(unit), u32(samples)), c.heard))] : []),
    track(sound ? 3 : 2, date, time, [0, 0], 0, scale, time, 'tmcd', atom('gmhd', gmin, atom('tmcd', style)), stbl(tmcd, [[frames, delta]], cat(u32(4), u32(frames)), c.codes)),
    vendor(form, udta, size, sound, model, dated, thumb, screen));
  const bare = ftyp.length + moov(0).length + 16, free = atom('free', zeros((HEAD_ALIGN - bare % HEAD_ALIGN) % HEAD_ALIGN));
  const head = cat(ftyp, moov(bare + free.length - 8), free, u32(0), str('mdat'));
  const runs = [head, ...parts.flatMap((p) => [joined(Array.from({ length: p.frames }, (_, i) => u32((start + Math.floor((p.from + i) / each)) % day))), ...p.pictures, ...p.sound])];
  const whole = lengthOf(runs);
  u32(whole);                                                                                  // (the file system's size word too)
  return { size: whole, runs, video: { size, frames, scale, delta, qp, every }, sound: sound ? { rate: sound.rate, channels: sound.channels, bytes: sound.bytes, samples } : null, start };
}
// The first n bytes of runs, in runs
export const headOf = (runs, n) => reader(runs)(n);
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
