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
//      CBS_START_PLAY_MOVIE and a state of zeros but its word +8, kind 3 with CBS_UPDATE_PLAY_TIME as the first picture is
//      shown and once for each second of the movie, at the end once more, then kind 2 with CBS_END_PLAY_MOVIE
//   sync 260 (0x50ad5f9f), after the end, and at once where MENU leaves a movie that still plays (X on E144): no parameter,
//      its answer not read
import { StreamError, readPicture, readSliceData } from '../dev/h264.mjs';

export const SYNC_MOVIE_INFO = 4, MOVIE_PLAY = 101, SYNC_MOVIE_END = 260;
export const CBS_UPDATE_PLAY_TIME = 1, CBS_END_PLAY_MOVIE = 23, CBS_START_PLAY_MOVIE = 86;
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
// What the view and the player need of a movie file: { date (mvhd's, [year, month, day, hour, minute, second]), size: [w, h], scale, delta (a picture's time), frames, seconds,
// avcC, samples, sound: {rate, channels} or null, timecode: {first, nominal, drop} or null, thumb and screen (the vendor
// data's two JPEGs, or null) }. MovieError for a file that is not one, or whose picture is not H.264 at one rate
export function readMovie(b) {
  const top = atoms(b, 0, b.length), moov = need(top.find((a) => a.type === 'moov'), 'moov'), mvhd = need(child(b, moov, 'mvhd'), 'mvhd'), made = be(b, mvhd.at + 4, b[mvhd.at] ? 8 : 4);
  const out = { date: made > EPOCH_1904 ? dateOf(made - EPOCH_1904) : [0, 0, 0, 0, 0, 0], sound: null, timecode: null, thumb: null, screen: null };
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
    } else if (kind === 'soun') out.sound = { rate: scale, channels: be(b, entry.at + 16, 2) };
    else if (kind === 'tmcd') { const [s] = samplesOf(b, stbl); if (s) out.timecode = { first: be(b, s.at, 4), nominal: b[entry.at + 24], drop: (be(b, entry.at + 12, 4) & 1) !== 0 }; }
  }
  if (!out.samples) refuse('no picture track');
  // (udta's TAGS: 12 bytes, then the atom OLYM with the two, as the firmware's parser reads them, 0x5052b859)
  const tags = child(b, moov, 'udta', 'TAGS');
  try {
    const olym = tags && atoms(b, tags.at + 12, tags.end).find((a) => a.type === 'OLYM'), jpeg = (a, head) => (a ? b.slice(a.at + head, a.at + head + be(b, a.at + head - 4, 4)) : null);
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
// The player's state of 40 bytes (0x50ad4cd3, D on the 19 bodies): +8 u32 3, +12 the whole seconds played, +16 the
// movie's length and +20 the position in 1/600 s, +28 u16 the time code's hour, minute, second and frame of the start,
// +36 its kind. X on E143: those values, the time code in the first alone; what +4 and +8 mean, ?
export function movieState(movie, position, { start = false, byte = true } = {}) {
  const tc = movie.timecode, code = tc && start ? timeCode(tc) : [0, 0, 0, 0], end = Math.floor(movie.seconds * MOVIE_UNITS);
  return pack(48, [[8, 4, 3], [12, 4, Math.floor(position / MOVIE_UNITS)], [16, 4, end], [20, 4, position], ...code.map((v, i) => [28 + 2 * i, 2, v]), [36, byte ? 1 : 4, codeKind(tc, byte)]]);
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

// ---- a movie being played, by the lab's clock (ns). Its first picture is shown when it is asked for (start), each next
// one a picture's time later, and it ends a picture's time after the last. run(now): what has come due, [{show: frame},
// {state, cbs, end}] in order
export class MoviePlayer {
  constructor(bytes, movie, { byte }) { this.m = movie; this.pictures = new MoviePictures(bytes, movie); this.byte = byte; this.start = null; this.shown = 0; this.second = 0; this.done = false; }
  at(n) { return this.start + Math.round(n * this.m.delta / this.m.scale * 1e9); }
  get position() { return Math.floor(Math.max(0, this.shown - 1) * this.m.delta / this.m.scale * MOVIE_UNITS); }
  run(now) {
    const out = [], state = (position, o) => movieState(this.m, position, { byte: this.byte, ...o });
    if (this.start === null) { this.start = now; out.push({ state: state(0, { start: true }), cbs: CBS_START_PLAY_MOVIE }); }
    while (!this.done && this.at(this.shown) <= now) {
      if (this.shown === this.m.frames) {
        const last = state(this.position);
        out.push({ state: last, cbs: CBS_UPDATE_PLAY_TIME }, { state: last, cbs: CBS_END_PLAY_MOVIE, end: true });
        this.done = true;
        break;
      }
      const show = this.pictures.step(), seconds = Math.floor(this.shown * this.m.delta / this.m.scale);
      this.shown += 1;
      if (show) out.push({ show });
      if (this.shown === 1 || seconds > this.second) { this.second = seconds; out.push({ state: state(this.position), cbs: CBS_UPDATE_PLAY_TIME }); }
    }
    return out;
  }
}
