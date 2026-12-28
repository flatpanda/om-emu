// A movie in playback without the native play module (S-MOVPLAY, src/lab/camapp.mjs; docs/model-survey.md finding 206):
// the .MOV file read as its format's public definition has it (QuickTime File Format), the requests of the GUI's movie
// operation with the layouts of their answers, and the clock of a movie being played. Pure: no session, no firmware.
// Addresses are E143's, D, unless a body is named.
//
// OlyHfwOpePlyMov's and OlyHfwOpePlyCom's requests, X on E143's native module (a movie of the lab's own played to its end):
//   sync 4 getMovieInfo (0x50ace0d2): the record of the movie shown (movieRecord), which one converter reads (0x50acc102)
//   async 101 play (0x50ad5df8): +16 u32 60 as the module's caller sets it, +20 u32 the first position (0: the start). Its
//      callback 0x50ad604e takes the notify's kinds 2 and 3 with a CBS id as the stack argument and the player's state as
//      the data (movieState; the converter 0x50ad4cd3), and posts the id in class 25. The native module: kind 3 with
//      CBS_START_PLAY_MOVIE and the first picture's state, kind 3 with CBS_UPDATE_PLAY_TIME at each second and each time
//      code of the file (MoviePlayer), at the end once more, then kind 2 with CBS_END_PLAY_MOVIE
//   sync 260 (0x50ad5f9f), after the end, and at once where MENU leaves a movie that still plays (X on E144): no parameter,
//      its answer not read
//   the controls, asynchronous (CONTROLS; docs/hle-gaps/4.8.md 4.8.61), each finished by its own notify, kind 2 with a
//      CBS id and the state; what they start is told by play's notify, kind 3, as a play is. A step with no picture to go to
//      ends in its kind 1 alone, whose result is an error (STEP_FIRST, STEP_LAST)
//   sync 241 setVolume (OlyHfwOpePlySnd): u32 0 to 100 in steps of 20, then a u32 target
//   sync 106 and 12 (forceStopMovie): a pause, then the end (D)
import { StreamError, readPicture, readSliceData } from '../dev/h264.mjs';

export const SYNC_MOVIE_INFO = 4, MOVIE_PLAY = 101, SYNC_MOVIE_END = 260;
export const CBS_UPDATE_PLAY_TIME = 1, CBS_END_PLAY_MOVIE = 23, CBS_START_PLAY_MOVIE = 86;
export const SYNC_VOLUME = 241, SYNC_MOVIE_PAUSE = 106, SYNC_MOVIE_STOP = 12, MOVIE_VOLUME = 100, VOLUME_MOST = 100;   // (MOVIE_VOLUME: the setting the volume keys write)
// The requests of a movie being played, their names the firmware's own traces (OlyHfwOpePlyMov::*, the ids behind them D
// on the 16 of the 19 bodies whose traces are in the image as stored, X on E144): do, and the CBS id of the end. A search shows
// intra pictures alone, each PACE of the movie's picture times one, `step` intra pictures on: slow without a speed in the
// request (+16 u16), else by it
const SLOW = { step: 1, pace: 0 }, SPEEDS = { 1: { step: 1, pace: 1 }, 3: { step: 3, pace: 2 } };
// (X, E143's native module, in lab time: 24 and 25 a second 500 or 480, 250 or 240 and 125 or 120 ms; 29.97 500, 234, 100;
// 50 480, 240, 120; 59.94 500, 250, 100. By the rounded rate; another rate: a half, a quarter and an eighth of a second, I)
const PACE = { 24: [12, 6, 3], 25: [12, 6, 3], 30: [15, 7, 3], 50: [24, 12, 6], 60: [30, 15, 6] };
const paceOf = ({ scale, delta }, k) => { const n = Math.round(scale / delta); return (PACE[n]?.[k] ?? Math.max(1, Math.floor(n / 2 ** (k + 1)))) * delta / scale * 1e9; };
export const CONTROLS = {
  102: { name: 'play', do: 'play', cbs: 86 }, 103: { name: 'reversePlay', do: 'search', dir: -1, rate: () => SLOW, cbs: 86 },
  104: { name: 'fastForward', do: 'search', dir: 1, rate: (v) => SPEEDS[v], cbs: 81 }, 105: { name: 'rewind', do: 'search', dir: -1, rate: (v) => SPEEDS[v], cbs: 91 },
  106: { name: 'pause', do: 'pause', cbs: 54 }, 107: { name: 'nextFrame', do: 'step', cbs: 159 }, 108: { name: 'forwardFrame', do: 'play', mute: true, cbs: 85 },
  109: { name: 'previousFrame', do: 'step', cbs: 159 }, 110: { name: 'rewindFrame', do: 'search', dir: -1, rate: () => SLOW, cbs: 85 },
  111: { name: 'moveToFirstFrame', do: 'step', cbs: 159 }, 112: { name: 'moveToLastFrame', do: 'step', cbs: 159 },
};
const SOUND_MS = 50;                                                                // (a host's queue holds few blocks: audio.mjs)
export const STEP_FIRST = 0xF0000012, STEP_LAST = 0xF0000018;                       // (no picture before, none behind: X, E143)
export const POSITION_AT = 20, MOVIE_UNITS = 600;                                  // (the state's times count 1/600 s, X)
export class MovieError extends RangeError { constructor(m) { super(m); this.name = 'MovieError'; } }
const refuse = (why) => { throw new MovieError(why); };

// ---- the file
const text = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n));
const be = (b, at, n) => { if (at + n > b.length) refuse(`the file ends inside a field at ${at}`); let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[at + i]; return v; };
// the atoms between two offsets: [{type, at (its content), end}]
function atoms(b, from, to) {
  const out = [];
  for (let at = from; at + 8 <= to;) {
    let n = be(b, at, 4), head = 8;
    if (n === 1) { n = be(b, at + 8, 8); head = 16; } else if (n === 0) n = to - at;
    if (n < head || at + n > to) refuse(`the atom ${JSON.stringify(text(b, at + 4, 4))} at ${at} has ${n} bytes, ${to - at} are left`);
    out.push({ type: text(b, at + 4, 4), at: at + head, end: at + n });
    at += n;
  }
  return out;
}
const child = (b, a, ...path) => path.reduce((p, type) => p && atoms(b, p.at, p.end).find((x) => x.type === type), a);
const need = (a, what) => a ?? refuse(`no ${what}`);
// a table's rows of n big-endian u32
const table = (b, a, n) => { const count = be(b, a.at + 4, 4); if (a.at + 8 + 4 * n * count > a.end) refuse(`${count} rows do not fit their atom`); return Array.from({ length: count }, (_, i) => Array.from({ length: n }, (_, k) => be(b, a.at + 8 + 4 * (n * i + k), 4))); };

// a track's samples in their order: [{at, size}]
function samplesOf(b, stbl) {
  const sizes = need(child(b, stbl, 'stsz'), 'stsz'), one = be(b, sizes.at + 4, 4), count = be(b, sizes.at + 8, 4), runs = table(b, need(child(b, stbl, 'stsc'), 'stsc'), 3);
  const co = child(b, stbl, 'stco'), chunks = co ? table(b, co, 1).map(([v]) => v) : (() => { const c = need(child(b, stbl, 'co64'), 'stco or co64'); return Array.from({ length: be(b, c.at + 4, 4) }, (_, i) => be(b, c.at + 8 + 8 * i, 8)); })();
  if (!one && sizes.at + 12 + 4 * count > sizes.end) refuse(`${count} samples do not fit stsz`);
  const out = [];
  for (let c = 0, r = 0; c < chunks.length && out.length < count; c++) {
    while (r + 1 < runs.length && runs[r + 1][0] <= c + 1) r += 1;
    for (let i = 0, at = chunks[c]; i < (runs[r]?.[1] ?? 0) && out.length < count; i++) { const size = one || be(b, sizes.at + 12 + 4 * out.length, 4); out.push({ at, size }); at += size; }
  }
  if (out.length !== count) refuse(`the chunks hold ${out.length} of ${count} samples`);
  return out;
}
const EPOCH_1904 = 2082844800, dateOf = (s) => { const d = new Date(1000 * s); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()]; };
// a sample's start in its track's time, from stts's rows [samples, a sample's time]
const startsOf = (times, count) => { const out = []; let t = 0; for (const [n, d] of times) for (let i = 0; i < n && out.length < count; i++) { out.push(t); t += d; } return out; };
// The sound of a track as the player hears it: whole numbers, two's complement, low byte first ('sowt', or 'lpcm' of version
// 2 with the flags signed and packed), one or two channels: {rate, channels, bytes, samples, runs: [{at, first, count}] by
// chunk} or {rate, channels, why}
function soundOf(b, stbl, entry, scale) {
  const version = be(b, entry.at + 8, 2), two = version === 2, channels = two ? be(b, entry.at + 40, 4) : be(b, entry.at + 16, 2), out = { rate: scale, channels };
  const bits = two ? be(b, entry.at + 48, 4) : be(b, entry.at + 18, 2), known = (entry.type === 'sowt' && !two && bits === 16) || (entry.type === 'lpcm' && two && be(b, entry.at + 52, 4) === 0xC && (bits === 16 || bits === 24));
  if (!known || (channels !== 1 && channels !== 2)) return { ...out, why: `a sound ${JSON.stringify(entry.type)} of ${channels} channels and ${bits} bits` };
  const bytes = bits / 8, unit = channels * bytes, runs = [], rows = table(b, need(child(b, stbl, 'stsc'), 'stsc'), 3), co = need(child(b, stbl, 'stco') ?? child(b, stbl, 'co64'), 'stco or co64'), wide = co.type === 'co64' ? 8 : 4;
  let first = 0;
  for (let c = 0, r = 0, n = be(b, co.at + 4, 4); c < n; c++) {
    while (r + 1 < rows.length && rows[r + 1][0] <= c + 1) r += 1;
    const at = be(b, co.at + 8 + wide * c, wide), count = rows[r]?.[1] ?? 0;
    if (at + count * unit > b.length) refuse(`the sound's chunk ${c + 1} runs past the file's end`);
    if (count) runs.push({ at, first, count });
    first += count;
  }
  return { ...out, bytes, samples: first, runs };
}
// What the view and the player need of a movie file: { date (mvhd's, [year, month, day, hour, minute, second]), size: [w, h], scale, delta (a picture's time), frames, seconds,
// avcC, samples, sync: the pictures that are intra ones, from 0 (stss), sound: soundOf or null, timecode: {first, nominal, drop} or
// null, codes: the count of each time code sample by the picture it lies at, thumb and screen (the vendor
// data's two JPEGs, or null) }. MovieError for a file that is not one, or whose picture is not H.264 at one rate
export function readMovie(b) {
  const top = atoms(b, 0, b.length), moov = need(top.find((a) => a.type === 'moov'), 'moov'), mvhd = need(child(b, moov, 'mvhd'), 'mvhd'), long = b[mvhd.at] !== 0, made = be(b, mvhd.at + 4, long ? 8 : 4);
  let marks = [];
  const out = { date: made > EPOCH_1904 ? dateOf(made - EPOCH_1904) : [0, 0, 0, 0, 0, 0], sound: null, timecode: null, codes: new Map(), thumb: null, screen: null };
  for (const trak of atoms(b, moov.at, moov.end).filter((a) => a.type === 'trak')) {
    const hdlr = child(b, trak, 'mdia', 'hdlr'), kind = hdlr && text(b, hdlr.at + 8, 4), stbl = child(b, trak, 'mdia', 'minf', 'stbl'), mdhd = child(b, trak, 'mdia', 'mdhd'), stsd = stbl && child(b, stbl, 'stsd');
    if (!stsd || !mdhd) continue;
    const [entry] = atoms(b, stsd.at + 8, stsd.end), scale = be(b, mdhd.at + (b[mdhd.at] ? 20 : 12), 4);
    if (!entry) continue;
    if (kind === 'vide' && !out.samples) {
      if (entry.type !== 'avc1') refuse(`the picture is ${JSON.stringify(entry.type)}, not H.264 (avc1)`);
      const times = table(b, need(child(b, stbl, 'stts'), 'stts'), 2), avcC = need(atoms(b, entry.at + 78, entry.end).find((a) => a.type === 'avcC'), 'avcC'), samples = samplesOf(b, stbl);
      if (!samples.length || new Set(times.map(([, d]) => d)).size !== 1 || !times[0][1] || !scale) refuse(`${samples.length} pictures at ${times.length} rates`);
      Object.assign(out, { size: [be(b, entry.at + 24, 2), be(b, entry.at + 26, 2)], scale, delta: times[0][1], frames: samples.length, seconds: samples.length * times[0][1] / scale, avcC: b.subarray(avcC.at, avcC.end), samples });
      const stss = child(b, stbl, 'stss');
      out.sync = stss ? table(b, stss, 1).map(([n]) => n - 1).filter((n) => n >= 0 && n < samples.length) : samples.map((_, i) => i);
    } else if (kind === 'soun' && !out.sound) out.sound = soundOf(b, stbl, entry, scale);
    else if (kind === 'tmcd' && !out.timecode) {
      const list = samplesOf(b, stbl), starts = startsOf(table(b, need(child(b, stbl, 'stts'), 'stts'), 2), list.length);
      if (list.length) out.timecode = { first: be(b, list[0].at, 4), nominal: b[entry.at + 24], drop: (be(b, entry.at + 12, 4) & 1) !== 0 };
      marks = list.map((s, i) => [(starts[i] ?? 0) / scale, be(b, s.at, 4)]);
    }
  }
  if (!out.samples) refuse('no picture track');
  for (const [t, n] of marks) out.codes.set(Math.round(t * out.scale / out.delta), n);
  // (udta's TAGS: 12 bytes, then the atom OLYM or OMDS with the two, as the firmware's parser reads them, 0x5052b859)
  const tags = child(b, moov, 'udta', 'TAGS');
  try {
    const olym = tags && atoms(b, tags.at + 12, tags.end).find((a) => a.type === 'OLYM' || a.type === 'OMDS'), jpeg = (a, head) => (a ? b.slice(a.at + head, a.at + head + be(b, a.at + head - 4, 4)) : null);
    // (32 bits of seconds wrap on 2040-02-06, movfile.mjs movFile: in a file with the vendor's data a value from before
    // 1970 is one from after it. Another maker's can be seconds since 1970, which say nothing here)
    if (olym && made && made <= EPOCH_1904 && !long) out.date = dateOf(made + 2 ** 32 - EPOCH_1904);
    if (olym) { out.thumb = jpeg(child(b, olym, 'thmb'), 8); out.screen = jpeg(child(b, olym, 'scrn'), 6); }
  } catch (e) { if (!(e instanceof MovieError)) throw e; }                            // (another maker's data: no small picture)
  return out;
}
// The time code of a count of frames: [hour, minute, second, frame]; drop frame leaves out the first two numbers of each
// minute but every tenth (movfile.mjs tcFrames, the other way round)
export function timeCode({ first, nominal, drop }) {
  let n = first;
  if (drop) { const ten = Math.floor(n / 17982), r = n % 17982; n += 18 * ten + (r < 1800 ? 0 : 2 * (1 + Math.floor((r - 1800) / 1798))); }
  const s = Math.floor(n / nominal);
  return [Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60, n % nominal];
}

// The movie's pictures one after the other: each sample's NAL units behind start codes, as the demuxer hands them to the
// decoder, read by src/dev/h264.mjs. Of a form it does not read: MovieError with its reason
export class MoviePictures {
  constructor(bytes, movie) {
    this.b = bytes; this.m = movie; this.held = { sps: new Map(), pps: new Map() }; this.next = 0; this.frame = null; this.sets = [];
    const c = movie.avcC;
    this.width = (c[4] & 3) + 1;
    let at = 5;
    for (const mask of [31, 255]) for (let n = be(c, at++, 1) & mask; n; n--) { const len = be(c, at, 2); this.sets.push(c.subarray(at + 2, at + 2 + len)); at += 2 + len; }
  }
  // the picture n, an intra one, out of the order: the next step() goes on behind it
  jump(n) { this.next = n; return this.step() ?? refuse(`picture ${n + 1}, one of stss's, is no intra picture`); }
  // the next picture: a frame [w, h, rows of YC 4:2:2] where it is a new one, null where it repeats the one before
  step() {
    const { at, size } = this.m.samples[this.next], units = this.next ? [] : [...this.sets], n = this.next++;
    if (at + size > this.b.length) refuse(`picture ${n + 1} runs past the file's end`);
    for (let p = at; p < at + size;) { const len = be(this.b, p, this.width); p += this.width; if (!len || p + len > at + size) refuse(`picture ${n + 1} has a unit of ${len} bytes`); units.push(this.b.subarray(p, p + len)); p += len; }
    const stream = new Uint8Array(units.reduce((k, u) => k + 4 + u.length, 0));
    let o = 0;
    for (const u of units) { stream[o + 3] = 1; stream.set(u, o + 4); o += 4 + u.length; }
    let pic, data;
    try { pic = readPicture(stream, this.held); data = readSliceData(stream.subarray(pic.at), pic); } catch (e) {
      if (!(e instanceof StreamError)) throw e;
      refuse(`picture ${n + 1}: ${e.message}`);
    }
    if (!data.planes) { if (!this.frame) refuse(`picture ${n + 1} repeats one that has not come`); return null; }
    const [w, h] = this.m.size, stride = 16 * pic.sps.mbs[0], [y, c] = data.planes;
    if (w > stride || h > 16 * pic.sps.mbs[1]) refuse(`a picture of ${pic.sps.mbs.join(' x ')} macroblocks for ${w} x ${h}`);
    this.frame = [w & ~1, h, Array.from({ length: h }, (_, r) => { const row = new Uint8Array(2 * (w & ~1)), a = r * stride, q = (r >> 1) * stride; for (let x = 0; x < (w & ~1); x++) { row[2 * x] = y[a + x]; row[2 * x + 1] = c[q + x]; } return row; })];
    return this.frame;
  }
}

// ---- the answers
const pack = (n, fields) => { const b = new Uint8Array(n), v = new DataView(b.buffer); for (const [at, size, x] of fields) if (size === 4) v.setUint32(at, x >>> 0, true); else if (size === 2) v.setUint16(at, x, true); else v.setUint8(at, x); return b; };
// The time code's kind: the GUI's own is 1 with drop frame and 2 without (X: "DF" and "NDF" on E144; E143 hands the
// module's word on, 2 for a file without). On the bodies before the OM-3 the state has a byte, which its converter turns
// round (E144 0x50853ecf..0x50853eea: 1 to 2, 2 to 1, D; turned), while the record's byte goes on as it is (0x5084c338, D)
const codeKind = (tc, turned = false) => (!tc ? 0 : tc.drop === turned ? 2 : 1);
// The player's state of 40 bytes (0x50ad4cd3, D on the 19 bodies): +8 u32 (below), +12 the whole seconds played, +16 the
// movie's length and +20 the position in 1/600 s, +28 u16 the hour, minute, second and frame of the time code the file has at
// that very picture (code, a count of frames; null: none, zeros), +36 its kind. X on E143: those values; +8 is the whole seconds of
// the length (3, 4, 6, 11 and 12 for movies of 3, 4, 6, 11.2 and 12 s)
export function movieState(movie, position, { code = null, byte = true } = {}) {
  const tc = movie.timecode, at = tc && code !== null ? timeCode({ ...tc, first: code }) : [0, 0, 0, 0], end = Math.floor(movie.frames * movie.delta * MOVIE_UNITS / movie.scale);
  return pack(48, [[8, 4, Math.floor(movie.seconds)], [12, 4, Math.floor(position / MOVIE_UNITS)], [16, 4, end], [20, 4, position], ...at.map((v, i) => [28 + 2 * i, 2, v]), [36, byte ? 1 : 4, codeKind(tc, byte)]]);
}
// The movie's record (getMovieInfo): the fields the file itself gives; layout: fact-like {code (the time code's place),
// byte, type, bytes and total (null where the build's record has none)} of src/fw/facts-play.mjs movieInfoLayout. X on
// E143's native module for a file of the lab's: the size, 25 at +52, 1 at +56 (expMode), the image type 2048, the time
// code, the file's size and the whole seconds as here; +48 (hasSound) 0 with a sound track too. The date is the file's
// own (mvhd's; I: E143's gave 0); +20 and +28 (metering, movie quality; 2 on E143) are not given, for the lab's file does
// not hold them
export const RECORD_BYTES = 832, MOVIE_IMAGE = 2048;
export function movieRecord(movie, bytes, layout) {
  const tc = movie.timecode, rate = Math.round(100 * movie.scale / movie.delta), fps = rate === 2398 ? rate : Math.round(rate / 100), code = tc ? timeCode(tc) : [0, 0, 0, 0], C = layout.code;
  const units = []; for (let i = 0, n = bytes; i < 5; i++) { units.push(n % 1024); n = Math.floor(n / 1024); }
  return pack(RECORD_BYTES, [[8, 2, movie.date[0]], ...movie.date.slice(1).map((v, i) => [10 + i, 1, v]), [16, 2, movie.size[0]], [18, 2, movie.size[1]], [52, 4, fps], [56, 4, 1], [layout.type, layout.byte ? 2 : 4, MOVIE_IMAGE],
    ...code.map((v, i) => [C + 2 * i, 2, v]), [C + 8, layout.byte ? 1 : 4, codeKind(tc)],
    ...(layout.bytes === null ? [] : units.reverse().map((v, i) => [layout.bytes + 2 * i, 2, v])), ...(layout.total === null ? [] : [[layout.total, 4, Math.floor(movie.seconds)]])]);
}

// ---- a movie being played, by the lab's clock (ns). Its first picture is shown when it is asked for, each next one a
// picture's time later, and it ends a picture's time after the last. run(now): what has come due, [{show: frame}, {state, cbs,
// end}, {sound: {t, from, count}}] in order. The states between the first and the last go out where the whole seconds played or the
// time code's hour, minute and second are others than in the one before (X, E143's native module: at each second, at
// each picture with a time code of its own and at the one behind it; in a search, where every picture has one, only where one of
// the two changes). control(id, speed, now): a request of CONTROLS
export class MoviePlayer {
  constructor(bytes, movie, { byte }) {
    this.m = movie; this.b = bytes; this.pictures = new MoviePictures(bytes, movie); this.byte = byte;
    this.start = null;         // the time picture 0 was, or would have been, shown at, as the play goes now
    this.shown = 0;            // the picture shown, from 1
    this.mode = 'play';        // 'play', 'pause' or 'search'
    this.search = null;        // { dir, step, pace (ns), own: the first picture is still to come out of a play, due }
    this.mute = false; this.heard = 0;   // the sound's next sample
    this.told = null; this.done = false;
  }
  at(n) { return this.start + Math.round(n * this.m.delta / this.m.scale * 1e9); }
  get position() { return Math.floor(Math.max(0, this.shown - 1) * this.m.delta * MOVIE_UNITS / this.m.scale); }   // (one division, last: a whole value stays whole)
  get code() { return this.m.codes.get(Math.max(0, this.shown - 1)) ?? null; }
  state() { return movieState(this.m, this.position, { code: this.code, byte: this.byte }); }
  // the state where it has news; `quiet`: only remembered, for it went out with a request's end
  tell(quiet = false) {
    const code = this.code, key = `${Math.floor(this.position / MOVIE_UNITS)} ${code === null || !this.m.timecode ? '0,0,0' : timeCode({ ...this.m.timecode, first: code }).slice(0, 3)}`, news = key !== this.told;
    this.told = key;
    return news && !quiet ? [{ state: this.state(), cbs: CBS_UPDATE_PLAY_TIME }] : [];
  }
  end() { const last = this.state(); this.done = true; return [{ state: last, cbs: CBS_UPDATE_PLAY_TIME }, { state: last, cbs: CBS_END_PLAY_MOVIE, end: true }]; }
  // the sound up to a time of the play: the samples behind the last ones given, in blocks of SOUND_MS and more unless `all`
  hear(until, all = false) {
    const s = this.m.sound;
    if (!s?.runs || this.mute || this.mode !== 'play') return [];
    const to = Math.min(s.samples, Math.floor((Math.min(until, this.at(this.m.frames)) - this.start) * s.rate / 1e9)), from = this.heard;
    if (to <= from || (!all && to < s.samples && to - from < s.rate * SOUND_MS / 1000)) return [];
    this.heard = to;
    return [{ sound: { t: this.start + Math.round(from * 1e9 / s.rate), from, count: to - from } }];
  }
  run(now) {
    const out = [];
    if (this.start === null) { this.start = now; out.push({ state: this.state(), cbs: CBS_START_PLAY_MOVIE }); this.tell(true); }
    while (!this.done && this.mode === 'play' && this.at(this.shown) <= now) {
      if (this.shown === this.m.frames) { out.push(...this.hear(this.at(this.shown), true), ...this.end()); break; }
      const show = this.pictures.step();
      this.shown += 1;
      if (show) out.push({ show });
      out.push(...this.tell());
    }
    while (!this.done && this.mode === 'search' && this.search.due <= now) {
      const { dir, step, pace, own } = this.search, sync = this.m.sync, cur = this.shown - 1, ahead = dir > 0 ? sync.filter((n) => n > cur) : sync.filter((n) => n < cur || (own && n === cur)).reverse();
      if (!ahead.length) { out.push(...this.end()); break; }
      out.push({ show: this.pictures.jump(ahead[Math.min(own ? 1 : step, ahead.length) - 1]) });
      this.shown = this.pictures.next;
      this.search = { ...this.search, own: false, due: this.search.due + pace };
      out.push(...this.tell());
    }
    if (!this.done) out.push(...this.hear(now));
    return out;
  }
  // where a step goes: the picture, or the error of one that has nowhere to go
  target(id) {
    const sync = this.m.sync, cur = this.shown - 1, before = sync.filter((n) => n < cur), behind = sync.filter((n) => n > cur);
    if (id === 107) return behind.length ? { to: behind[0] } : { error: STEP_LAST };
    if (id === 112) return sync.at(-1) !== cur ? { to: sync.at(-1) } : { error: STEP_LAST };   // (back, too, out of the last ones: X)
    return before.length ? { to: id === 109 ? before.at(-1) : before[0] } : { error: STEP_FIRST };
  }
  // the error a request ends in at once, or 0
  refused(id) { return CONTROLS[id].do === 'step' ? this.target(id).error ?? 0 : 0; }
  control(id, speed, now) {
    const c = CONTROLS[id], was = this.mode, out = this.run(now);
    if (this.done) return out;
    out.push(...this.hear(now, true));
    if (c.do === 'search') {
      const r = c.rate(speed) ?? refuse(`${c.name} (${id}) at speed ${speed}: only ${Object.keys(SPEEDS).join(' and ')} are known`);
      // (out of a play the first picture comes at once, back the one it is in; else after the first interval: X)
      this.mode = 'search'; const pace = paceOf(this.m, r.pace);
      this.search = { dir: c.dir, step: r.step, pace, own: was === 'play', due: was === 'play' ? now : now + pace };
    } else this.mode = c.do === 'play' ? 'play' : 'pause';
    if (c.do === 'play') {
      this.start += now - this.at(this.shown); this.mute = !!c.mute;                    // (the next picture at once, X)
      if (this.m.sound?.rate) this.heard = Math.ceil((this.shown * this.m.delta / this.m.scale) * this.m.sound.rate - 1e-6);
    }
    if (c.do === 'step') { const { to } = this.target(id); if (to !== undefined) { out.push({ show: this.pictures.jump(to) }); this.shown = to + 1; } }
    out.push({ state: this.state(), cbs: c.cbs, own: true }, ...(c.do === 'step' ? this.tell() : []));
    return out;
  }
  // samples of the sound as 16-bit numbers, each side times a gain: `from` and `count` as run() gives them
  samples({ from, count }, gain = 1) {
    const { runs, channels, bytes } = this.m.sound, out = new Int16Array(count * channels), b = this.b;
    let o = 0;
    for (const r of runs) {
      const a = Math.max(from, r.first), z = Math.min(from + count, r.first + r.count);
      for (let p = r.at + (a - r.first) * channels * bytes, n = (z - a) * channels; n > 0; n--, p += bytes) {
        const v = bytes === 2 ? (b[p] | b[p + 1] << 8) << 16 >> 16 : (b[p] << 8 | b[p + 1] << 16 | b[p + 2] << 24) / 65536;
        out[o++] = Math.max(-32768, Math.min(32767, Math.round(v * gain)));
      }
    }
    return out;
  }
}
