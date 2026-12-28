// A movie in playback without the native play module (S-MOVPLAY: src/lab/playmovie.mjs, src/lab/camapp.mjs movie_start
// and movie_run; docs/model-survey.md finding 206):
//   movieFileUnits      without firmware: the lab's movie file read back (readMovie) against the independent reader
//                       (refs/mov.mjs): size, rate, pictures, sound, small picture, date and time code; the first decoded
//                       picture sample by sample, the later ones repeats; the time code of counts with and without drop
//                       frame. The controls: a file cut short, one without a picture track, a High profile stream and a
//                       picture that repeats nothing are refused by name
//   moviePlayerUnits    without firmware: the states of a movie of 75 pictures at 25 a second as E143's native module gave
//                       them (X, finding 206), byte by byte, and their CBS ids; each picture shown at its own time however
//                       the clock is cut; a session that looks once after the end gets every state
//   movieLayoutUnits    (the main blocks unpacked, no session) the record's layout on the 19 bodies (movieInfoLayout);
//                       the control: an image with the sender's request changed has none; and the movie file's vendor
//                       atom as each parser asks for it (movieVendor)
//   playOldMovieSession the process's model, one of the 16 bodies, or E143 with control camapp 1 (whose recording leaves no
//                       file there: one of the lab's is on the card): a movie by REC, PLAY: its view, with the small picture of
//                       its file; OK, OK: Play Movie. The live-view plane gets the file's first picture (refs/mov.mjs), the
//                       movie lasts as long as its pictures, the GUI reaches ID_ST_PLAY_MOVIE and is back at the view after
//                       the end, twice; MENU in a movie ends it at once and nothing is drawn over the view
//   playOldMovieRefusal (E144) a movie of another form (High profile): its view is shown, Play Movie stops the session by
//                       S-MOVPLAY's name
//   movieControlUnits   without firmware: pause, the steps, the searches, resume and the frame plays of 300 pictures at 25 a second
//                       against what E143's native module did with the same requests (X, docs/hle-gaps/4.8.md 4.8.61): the
//                       pictures, the CBS ids, the errors at the ends; the sound against the independent reader's samples
//   playOldMovieControls the process's model, as above: a movie with a tone, its keys: OK pauses it and it stands, RIGHT and
//                       LEFT step, OK goes on, RIGHT and LEFT search, UP turns the sound up, MENU stops it. The host's
//                       sound is the file's, sample by sample at the full volume and at the pictures' times, and silence in
//                       a pause and a search. The control: the file's sound a picture later is not what was heard. A volume
//                       key in the single view, and on E143 in a movie without sound, is counted in play_unanswered (241)
//   OM_EMU_MODEL=E144 node emu/test/test_playoldmovie.mjs [units|session|controls|refusal]     (exit 1 on a failure)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMov, readAvc } from '../refs/mov.mjs';
import { movFile, pieces } from '../src/lab/movfile.mjs';
import { jpegOfFrame } from '../src/lab/jpeg.mjs';
import { MovieError, CONTROLS, STEP_FIRST, STEP_LAST, MoviePictures, MoviePlayer, movieRecord, movieState, readMovie, timeCode, CBS_END_PLAY_MOVIE, CBS_START_PLAY_MOVIE, CBS_UPDATE_PLAY_TIME } from '../src/lab/playmovie.mjs';
import { notRun } from './testrun.mjs';
import { buildMov, screenOf, thumbOf } from './test_playmovie.mjs';
import { MIXED_BODIES, openMixed } from './test_playmixed.mjs';

export const OLD_MOVIE_BODIES = [...MIXED_BODIES, 'E143'];
const EMU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// (the bodies whose UP and DOWN in the single view set the volume, X; on the others they jump, open the menu or do nothing)
const VIEW_VOLUME = new Set(['E118', 'E120', 'E122', 'E125', 'E134', 'E137', 'E139', 'E143', 'E144', 'E148']);
const VIEW = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE', PLAYING = 'SS_PLAY_MOVIE_SLIDE/ID_ST_PLAY_MOVIE', WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY';
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); return !!c; } }; };
const COLOURS = Array.from({ length: 12 }, (_, i) => [40 + 15 * i, 100 + 5 * i, 150 - 4 * i]);                // (a small picture's 4 x 3 patches)
const J = JSON.stringify, same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const joined = (list) => { const out = new Uint8Array(list.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of list) { out.set(p, o); o += p.length; } return out; };
const thrown = (f) => { try { f(); } catch (e) { return e; } return null; };

// a w x h frame whose samples all differ from their neighbours'
const frameOf = (w, h, by = 0) => [w, h, Array.from({ length: h }, (_, y) => Uint8Array.from({ length: 2 * w }, (_v, i) => 16 + (7 * i + 13 * (y >> (i & 1)) + (i >> 3) + by) % 200))];
const lab = (o = {}) => {
  const frame = frameOf(64, 48), small = (size) => ({ size, jpeg: jpegOfFrame(frameOf(...size)) });
  const f = movFile({ code: 25, frames: 75, frame, later: [frameOf(64, 48, 50)], sound: { rate: 48000, channels: 2, bytes: 2, runs: [4 * 144000] }, tc: { seconds: 61, frame: 7, drop: false, first: null }, clock: [2026, 12, 27, 10, 20, 30], model: 'om-emu', thumb: small([160, 120]), screen: small([640, 480]), ...o });
  return { frame, bytes: joined([...pieces(f.runs, 65536)].map((p) => p.slice())), thumb: small([160, 120]).jpeg };
};
// a frame against the independent reader's samples: the first difference, or null
const differs = ([w, h, rows], pic, n = 0) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [Y, Cb, Cr] = pic.sample(x, y, n), r = rows[y]; if (r[2 * x] !== Y || r[4 * (x >> 1) + 1] !== Cb || r[4 * (x >> 1) + 3] !== Cr) return [x, y]; }
  return null;
};

export function movieFileUnits() {
  const t = tester(), { ok } = t;
  for (const o of [{}, { code: 30, frames: 31, sound: null, tc: { seconds: 3661, frame: 2, drop: true, first: null } }]) {
    const { bytes, thumb } = lab(o), m = readMovie(bytes), ref = readMov(bytes), v = ref.tracks.find((x) => x.type === 'vide'), what = `${m.frames} pictures at ${m.scale}/${m.delta}`;
    ok(m.size.join() === `${v.width},${v.height}` && m.frames === v.samples.count && m.scale === v.timescale && m.frames * m.delta === v.duration && Math.abs(m.seconds - v.duration / v.timescale) < 1e-9, `${what}: ${m.size}, ${m.seconds} s`);
    ok(m.date.join() === '2026,12,27,10,20,30' && same(m.thumb, thumb) && m.screen.length > 1000, `${what}: the date ${m.date}, a small picture of ${m.thumb?.length} bytes`);
    ok(o.sound === null ? m.sound === null : m.sound.rate === 48000 && m.sound.channels === 2 && m.sound.samples === ref.tracks.find((x) => x.type === 'soun').samples.count, `${what}: the sound ${J(m.sound)}`);
    ok(timeCode(m.timecode).join() === (o.code ? '1,1,1,2' : '0,1,1,7') && m.timecode.drop === !!o.code, `${what}: the time code ${timeCode(m.timecode)}`);
    const p = new MoviePictures(bytes, m), first = p.step(), avc = readAvc(bytes, v), off = differs(first, avc);
    ok(off === null, `${what}: the first picture differs from the independent reader's at ${off}`);
    // (S-MOVFILE's file has an intra picture at a chunk's start, by turns of the views given: those are new ones)
    const later = Array.from({ length: m.frames - 1 }, (_, i) => [i + 1, p.step()]), fresh = later.filter(([, x]) => x);
    ok([0, ...fresh.map(([i]) => i)].join() === v.samples.sync.map((i) => i - 1).join() && fresh.length > 1 && fresh.every(([i, x]) => differs(x, avc, i) === null) && differs(first, avc, fresh[0][0]) !== null,
      `${what}: pictures ${fresh.map(([i]) => i)} are new, the sync samples ${v.samples.sync}, and the independent reader's; each other repeats`);
  }
  // (29.97 with drop frame: 1800 frames end the first minute, whose next number is ;02; ten minutes are 17982)
  const drop = (first) => timeCode({ first, nominal: 30, drop: true }).join();
  ok(drop(1799) === '0,0,59,29' && drop(1800) === '0,1,0,2' && drop(3597) === '0,1,59,29' && drop(3598) === '0,2,0,2' && drop(17981) === '0,9,59,29' && drop(17982) === '0,10,0,0', `drop frame: ${[1799, 1800, 3597, 3598, 17981, 17982].map(drop)}`);
  ok(timeCode({ first: 1800, nominal: 30, drop: false }).join() === '0,1,0,0', 'without drop frame 1800 is a minute');
  // a clock past 2040-02-06, where the file's 32 bits of seconds since 1904 wrap: the file is made, its date read back
  for (const clock of [[2040, 2, 6, 6, 28, 15], [2040, 2, 6, 6, 28, 17], [2041, 1, 1, 0, 0, 0], [2099, 12, 31, 23, 59, 59]]) {
    let date = null; try { date = readMovie(lab({ clock }).bytes).date.join(); } catch (e) { date = e.message; }
    ok(date === clock.join(), `the clock at ${clock}: the file's date ${date}`);
  }
  // (the same value without the vendor's data, as a file whose writer counts from 1970 has it: no date, not one of 2094)
  const other = lab({ clock: [2094, 1, 21, 0, 0, 0] }).bytes, tag = [...other.keys()].find((i) => /^(?:OLYM|OMDS)$/.test(String.fromCharCode(...other.subarray(i, i + 4))));
  other[tag] = 0x58;
  ok(readMovie(other).date.every((v) => v === 0), `another maker's date from before 1970: ${readMovie(other).date}`);
  // the controls
  const { bytes } = lab(), m = readMovie(bytes), refused = (f, re) => { const e = thrown(f); return e instanceof MovieError && re.test(e.message); };
  ok(refused(() => readMovie(bytes.subarray(0, 900)), /./), 'a file cut short in moov is refused');
  ok(refused(() => readMovie(bytes.subarray(0, 24)), /no moov/), 'a file without moov is refused');
  const nameless = bytes.slice(), at = Buffer.from(nameless.buffer).indexOf('avc1', 48, 'latin1'); nameless.set(Buffer.from('hvc1'), at);
  ok(refused(() => readMovie(nameless), /hvc1.*not H\.264/), 'a picture track of another codec is refused by its name');
  const high = buildMov({ thumb: thumbOf(COLOURS), screen: screenOf(COLOURS) }), hm = readMovie(high);
  ok(hm.thumb && refused(() => new MoviePictures(high, hm).step(), /profile_idc 100/), 'a High profile stream: its small picture is read, its first picture refused');
  ok(refused(() => { const p = new MoviePictures(bytes, m); p.step(); p.frame = null; p.step(); }, /repeats one/), 'a skipped picture with none before it is refused');
  return { checks: t.checks, bad: t.bad };
}

// E143's native module's states for 75 pictures at 25 a second with the start time code 00:01:01:07 (X, the notify's data
// under camapp 3, u32 words): the start's, those at each second of the play and of the time code, which is 0 at a picture
// without one of its own, and at the end. sparse: a time code at each thirteenth picture alone, as S-MOVFILE's files had
// until each picture got one
const words = (s) => Uint8Array.from(s.match(/../g).map((x) => parseInt(x, 16)));
const START = words('00000000000000000300000000000000080700000000000000000000000001000100070002000000'), AT = (n, sparse = false) => { const b = START.slice(), v = new DataView(b.buffer), code = 61 * 25 + 7 + n; v.setUint32(12, Math.floor(n / 25), true); v.setUint32(20, 24 * n, true); [0, Math.floor(code / 1500), Math.floor(code / 25) % 60, code % 25].forEach((x, i) => v.setUint16(28 + 2 * i, sparse && n % 13 ? 0 : x, true)); return b; };
export function moviePlayerUnits() {
  const t = tester(), { ok } = t, { bytes } = lab(), m = readMovie(bytes), T0 = 5e9;
  // whole 1/600 s stay whole at a rate whose seconds are none: 82 pictures of 3600/90000 s are 1968 of them, not 1967
  const at25 = { ...m, scale: 90000, delta: 3600, frames: 82, seconds: 82 * 3600 / 90000 }, u32 = (b, o) => new DataView(b.buffer, b.byteOffset).getUint32(o, true);
  const over = Object.create(MoviePlayer.prototype, { shown: { value: 83 }, m: { value: at25 } }).position;
  ok(u32(movieState(at25, 0), 16) === 1968 && over === 1968, `82 pictures at 3600/90000: the length ${u32(movieState(at25, 0), 16)}, the position behind them ${over}`);
  const run = (cuts, movie = m) => {
    const p = new MoviePlayer(bytes, movie, { byte: false }), out = [];
    for (const ms of cuts) { for (const s of p.run(T0 + ms * 1e6)) out.push({ ms, ...s }); }
    return { p, out, states: out.filter((s) => s.state) };
  };
  const every = Array.from({ length: 311 }, (_, i) => 10 * i), a = run(every);
  const wantOf = (at, sparse) => [[0, CBS_START_PLAY_MOVIE, START], ...at.map((n) => [40 * n, CBS_UPDATE_PLAY_TIME, AT(n, sparse)]), [3000, CBS_UPDATE_PLAY_TIME, AT(74, sparse)], [3000, CBS_END_PLAY_MOVIE, AT(74, sparse)]];
  const want = wantOf([18, 25, 43, 50, 68], false), old13 = run(every, { ...m, codes: new Map([...m.codes].filter(([n]) => n % 13 === 0)) });
  for (const [what, r, w] of [['the states', a, want], ['the states of a file with few time codes', old13, wantOf([1, 13, 14, 25, 26, 27, 39, 40, 50, 52, 53, 65, 66], true)]]) {
    ok(r.states.length === w.length && w.every(([ms, cbs, b], i) => r.states[i].ms === ms && r.states[i].cbs === cbs && same(r.states[i].state.subarray(0, 40), b)), `${what}: ${r.states.map((s) => `${s.ms} ms ${s.cbs} ${Buffer.from(s.state.subarray(0, 40)).toString('hex')}`).join('; ')}`);
  }
  ok(a.states.filter((s) => s.end).length === 1 && a.states.at(-1).end && a.p.done && a.p.shown === 75 && a.out.filter((s) => s.show).map((s) => s.ms).join() === '0,480,960,1440,1920,2400,2880' && !a.p.run(T0 + 9e9).length,
    `the end once, after ${a.p.shown} pictures, new ones at ${a.out.filter((s) => s.show).map((s) => s.ms)} ms`);
  const p = new MoviePlayer(bytes, m, { byte: false });
  ok([0, 39, 40, 999, 1000, 2999].map((ms) => { p.run(T0 + ms * 1e6); return p.shown; }).join() === '1,1,2,25,26,75' && !p.done, 'each picture at its own time');
  const once = run([0, 60000]);
  ok(once.states.length === want.length && once.states.every((s, i) => same(s.state, a.states[i].state)), 'a clock that comes once more, after the end: every state');
  // the bodies before the OM-3: the kind of the time code is a byte, turned round in the state and not in the record
  const old = movieState(m, 0, { code: 1532, byte: true }), dropped = { ...m, timecode: { ...m.timecode, drop: true } };
  ok(old[36] === 1 && movieState(dropped, 0, { byte: true })[36] === 2 && movieState(dropped, 0, { byte: false })[36] === 1, `the state's kind: ${old[36]}`);
  // the record E143's native module gave for a file of 1280 x 720 (X): the same words here for this one's size
  const at = { code: 760, byte: false, type: 732, bytes: 788, total: 800 }, size = 2 ** 20 + 916 * 1024 + 213, r = movieRecord({ ...m, size: [1280, 720] }, size, at), v = new DataView(r.buffer), u = (o) => v.getUint32(o, true).toString(16);
  ok([[16, '2d00500'], [52, '19'], [56, '1'], [732, '800'], [760, '10000'], [764, '70001'], [768, '2'], [792, '3940001'], [796, 'd5'], [800, '3']].every(([o, x]) => u(o) === x), `the record: ${[16, 52, 56, 732, 760, 764, 768, 792, 796, 800].map(u)}`);
  const few = movieRecord(m, size, { code: 752, byte: true, type: 720, bytes: null, total: null });
  ok(few[720] === 0 && few[721] === 8 && few[760] === 2 && few.subarray(764).every((x) => !x), 'a build whose record has no size and no length gets none');
  return { checks: t.checks, bad: t.bad };
}

// The sound given, against the independent reader's samples of the file: pieces [{t (ns), samples (Int16Array)}], one after the other
// from the frame `from` on: the first frame that differs, or null
const heardOff = (bytes, track, list, from) => {
  const n = track.samples.at(0)[1], ch = track.entry.channels, w = n / ch, v = new DataView(bytes.buffer, bytes.byteOffset);
  if (w !== 2) throw new Error(`a sound of ${w} bytes a sample`);
  for (const s of list) for (let i = 0; i < s.length; i += ch, from++) for (let c = 0; c < ch; c++) if (v.getInt16(track.samples.at(from)[0] + 2 * c, true) !== s[i + c]) return from;
  return null;
};

export function movieControlUnits() {
  const t = tester(), { ok } = t, sound = new Uint8Array(4 * 576000);
  for (let i = 0, v = new DataView(sound.buffer); i < 1152000; i++) v.setInt16(2 * i, (i * 7919) & 0xFFFF, true);
  const f = movFile({ code: 25, frames: 300, frame: frameOf(64, 48), later: [frameOf(64, 48, 50)], sound: { rate: 48000, channels: 2, bytes: 2, runs: [sound] }, tc: { seconds: 61, frame: 7, drop: false, first: null }, clock: [2026, 12, 27, 10, 20, 30], model: 'om-emu', thumb: { size: [160, 120], jpeg: thumbOf(COLOURS) }, screen: { size: [640, 480], jpeg: screenOf(COLOURS) } });
  const bytes = joined([...pieces(f.runs, 65536)].map((p) => p.slice())), m = readMovie(bytes), track = readMov(bytes).tracks.find((k) => k.type === 'soun'), T0 = 7e9;
  // a play, then requests at times (ms): what came, [ms, picture from 0 or CBS id]
  const play = (list, until) => {
    const p = new MoviePlayer(bytes, m, { byte: true }), out = [], q = [...list];
    for (let ms = 0; ms <= until && !p.done; ms += 10) {
      let got = p.run(T0 + ms * 1e6).map((s) => ({ ...s, at: p.shown - 1 }));
      while (q.length && q[0][0] <= ms) { const [, id, speed = 0] = q.shift(), error = p.refused(id); if (error) out.push({ ms, id, error }); else got = got.concat(p.control(id, speed, T0 + ms * 1e6).map((s) => ({ ...s, at: p.shown - 1 }))); }
      out.push(...got.map((s) => ({ ms, ...s })));
    }
    return { p, out, pics: out.filter((s) => s.show).map((s) => s.at), own: out.filter((s) => s.own).map((s) => s.cbs), errors: out.filter((s) => s.error).map((s) => [s.id, s.error]), sound: out.filter((s) => s.sound).map((s) => s.sound) };
  };
  ok(J(Object.entries(CONTROLS).map(([id, c]) => [+id, c.cbs])) === J([[102, 86], [103, 86], [104, 81], [105, 91], [106, 54], [107, 159], [108, 85], [109, 159], [110, 85], [111, 159], [112, 159]]), 'the CBS ids of the requests\' ends');
  // (an intra picture in each chunk of 12) pause at picture 27; on to 36, back 24, 12, 0, none before; the last, none
  // behind; the first; on again
  const s = play([[1090, 106], [1600, 107], [2100, 109], [2600, 109], [3100, 109], [3600, 109], [3700, 111], [4100, 112], [4600, 107], [4700, 112], [5100, 111], [5600, 102]], 6400);
  ok(s.pics.join() === '0,12,24,36,24,12,0,288,0,12', `the steps go to the pictures ${s.pics}`);
  ok(s.own.join() === '54,159,159,159,159,159,159,86' && J(s.errors) === J([[109, STEP_FIRST], [111, STEP_FIRST], [107, STEP_LAST], [112, STEP_LAST]]), `their ends ${s.own}, the errors ${J(s.errors)}`);
  ok(s.p.shown === 22 && s.p.mode === 'play' && s.out.find((x) => x.ms > 5600 && x.state)?.ms !== undefined, `on from the first picture: ${s.p.shown} shown 800 ms later`);
  const mid = play([[11900, 106], [12000, 112]], 12100);
  ok(mid.pics.at(-1) === 288 && !mid.errors.length, `moveToLastFrame: ${mid.pics.at(-1)}`);
  // the searches (the first picture at the clock's next step): forward, faster; back, faster to the start
  const q = play([[600, 104, 1], [1700, 104, 3], [2400, 103], [3500, 105, 1], [4300, 105, 3]], 9000), at = q.out.filter((x) => x.show && x.ms >= 600).map((x) => [x.ms, x.at]);
  ok(J(at.slice(0, 12)) === J([[610, 24], [840, 36], [1080, 48], [1320, 60], [1560, 72], [1820, 108], [1940, 144], [2060, 180], [2180, 216], [2300, 252], [2880, 240], [3360, 228]]), `the searches show ${J(at.slice(0, 12))}`);
  ok(at.slice(12).map(([, n]) => n).join() === '216,204,192,156,120,84,48,12,0' && q.p.done && q.out.at(-1).cbs === CBS_END_PLAY_MOVIE && q.out.at(-1).ms - at.at(-1)[0] === 120, `back to the start: ${at.slice(12)}, the end ${q.out.at(-1).ms}`);
  ok(q.sound.every((x) => x.t < T0 + 6e8) && q.own.join() === '81,81,86,91,91', `no sound in a search: the last at ${(q.sound.at(-1).t - T0) / 1e6} ms`);
  ok(/speed 2/.test(thrown(() => play([[600, 104, 2]], 700))?.message), 'another speed is refused by name');
  // out of a play, back: the picture it is in first; a frame play is silent, rewindFrame 480 ms a picture
  const b = play([[900, 103]], 1000), h = play([[900, 106], [1000, 108], [1900, 106], [2000, 110], [2700, 106]], 2800);
  ok(b.pics.join() === '0,12,12' && h.own.join() === '54,85,54,85,54' && h.sound.every((x) => x.t < T0 + 9e8) && h.pics.join() === '0,12,24,36,36', `backward out of a play: ${b.pics}; the frame plays: ${h.pics}, ${h.own}`);
  // the sound: each block behind the one before, all of the file's; after a pause from the next picture's sample on
  const whole = play([], 12100), all = whole.sound.map((x) => whole.p.samples(x));
  ok(whole.p.done && all.reduce((n, x) => n + x.length, 0) === 1152000 && heardOff(bytes, track, all, 0) === null && heardOff(bytes, track, all.slice(0, 2), 1) === 1, 'the sound is the file\'s, and not that a frame later');
  ok(whole.sound.every((x, i) => !i || (Math.abs(x.t - whole.sound[i - 1].t - whole.sound[i - 1].count * 1e9 / 48000) < 2 && x.count >= 2400) || i === whole.sound.length - 1), 'each block starts where the one before ends');
  const r = play([[1000, 106], [3000, 102]], 4000), later = r.sound.filter((x) => x.t >= T0 + 1.5e9);
  ok(later[0].t === T0 + 3e9 && later[0].from === 26 * 1920 && heardOff(bytes, track, later.map((x) => r.p.samples(x)), 26 * 1920) === null && r.p.at(26) === T0 + 3e9, `after the pause from sample ${later[0].from} at ${(later[0].t - T0) / 1e6} ms`);
  ok(same(r.p.samples({ from: 5, count: 3 }, 0.5), r.p.samples({ from: 5, count: 3 }).map((x) => Math.round(x * 0.5))) && r.p.samples({ from: 5, count: 3 }, 0).every((x) => !x), 'the gain');
  return { checks: t.checks, bad: t.bad };
}

// the record's layout on each body: [the time code, a byte or a word behind it, the image type, the size, the length], D
const LATE = [760, false, 732, 788, 800], WIDE = [764, true, 732, null, null], FEW = [752, true, 720, null, null];
const LAYOUTS = { E143: LATE, E146: LATE, E147: LATE, E148: LATE, E144: [760, true, 732, 780, 796], E139: [760, true, 732, null, null], E134: WIDE, E125: WIDE, E145: WIDE, E129: WIDE, E132: WIDE,
  E137: FEW, E142: FEW, E140: FEW, E133: FEW, E130: FEW, E118: FEW, E120: FEW, E122: FEW };
// the vendor atom and the size of its prms that each body's movie parser asks for (movieVendor,
// src/fw/facts-movfile.mjs; D, the parser's own numbers + 50); the movie editor of E143 and E146 copies 44 bytes more
// than 517, E147's than 519
const VENDORS = { E118: 'OLYM 297', E120: 'OLYM 297', E122: 'OLYM 297', E125: 'OLYM 512', E129: 'OLYM 504', E130: 'OLYM 496', E132: 'OLYM 496', E133: 'OLYM 504', E134: 'OLYM 512', E137: 'OLYM 512', E139: 'OLYM 512', E140: 'OLYM 512', E142: 'OLYM 512', E143: 'OMDS 517', E144: 'OMDS 517', E145: 'OMDS 517', E146: 'OMDS 517', E147: 'OMDS 519', E148: 'OMDS 519' };
export async function movieLayoutUnits() {
  const { movieVendor } = await import('../src/fw/facts-movfile.mjs'), vendorOf = (img) => { try { const v = movieVendor(img); return `${v.maker} ${v.prms}`; } catch (e) { return e.message; } };
  const { MODELS, romPath } = await import('../src/fw/models.mjs'), { expandImage } = await import('../src/fw/expand.mjs'), { movieInfoLayout } = await import('../src/fw/facts-play.mjs');
  const t = tester(), { ok } = t, REPO = path.resolve(EMU, '..');
  let bodies = 0;
  for (const [code, m] of Object.entries(MODELS)) {
    const file = path.join(REPO, romPath(m));
    if (!fs.existsSync(file)) { notRun(`the movie record's layout on ${code}`, 'its main block is not unpacked'); continue; }
    const img = expandImage(new Uint8Array(fs.readFileSync(file)), { base: m.image_base, preload: [] });
    let got;
    try { const g = movieInfoLayout(img); got = [g.code, g.byte, g.type, g.bytes, g.total]; } catch (e) { got = e.message; }
    bodies += 1;
    ok(J(got) === J(LAYOUTS[code]), `${code}: ${J(got)}, found ${J(LAYOUTS[code])}`);
    ok(vendorOf(img) === VENDORS[code], `${code}: the movie file's vendor atom ${vendorOf(img)}, found ${VENDORS[code]}`);
    if (code === 'E143') {
      const other = img.slice();
      other[0x52b9af] ^= 1;                                                        // (the comparison with OMDS, 0x5052b9ad)
      const one = vendorOf(other);
      other[0x52b9a7] ^= 1;                                                        // (the one with OLYM, 0x5052b9a5)
      ok(one === 'OLYM 517' && /^movieVendor: 0 comparisons/.test(vendorOf(other)), `the controls: without the comparison with OMDS ${one}, without both ${vendorOf(other)}`);
      other[0xACE0D0] = 5;                                                         // (mov 4,d0 at 0x50ace0cf)
      ok(/0 senders/.test(thrown(() => movieInfoLayout(other))?.message), 'the control: request 5 in the sender\'s place has no converter');
    }
  }
  return { checks: t.checks, bad: t.bad, bodies };
}

const session = async (t, tag, args, f) => {
  let x = null;
  try { x = await openMixed(...args); await f(x); } catch (e) { t.ok(false, `${tag}: ${(e.stack ?? String(e)).slice(0, 1200)}`); }
  finally { try { x?.pl.close_session(); } catch { /* stopped */ } }
};
const PICTURE = (x, at) => x.ca.play_list[at] && x.ca.pictures.movie(x.ca.play_list[at]).bytes;

export async function playOldMovieSession() {
  const t = tester(), { ok } = t, tag = process.env.OM_EMU_MODEL;
  const given = tag === 'E143';
  await session(t, tag, given ? [[['P1010001.MOV', lab().bytes]], { camapp: '1' }] : [null], async (x) => {
    const { s, ca, idle, press, gui, status } = x, lab_ms = () => s.lab.lab_time() / 1e6;
    let drawn = [], ends = [];
    const plane = s.scene_playview.bind(s), run = ca.movie_run.bind(ca);
    s.scene_playview = (view, ...rest) => { drawn.push(view); return plane(view, ...rest); };
    ca.movie_run = () => { const before = status().movie_play?.played ?? 0; run(); if ((status().movie_play?.played ?? 0) > before) ends.push(lab_ms()); };
    // (a tone at the sound input: the movie has a sound track that is no silence, S-SOUNDIN)
    if (!given) { x.pl.submit({ type: 'sound', source: { tone: 1000, level: -12 } }); x.pl.tick(); press('rec', 2200); press('rec', 1500); }
    let g = press('play', 1200);
    const bytes = PICTURE(x, 0), mov = bytes && readMov(bytes), v = mov?.tracks.find((k) => k.type === 'vide'), long = v && Math.ceil(1000 * v.duration / v.timescale);
    ok(g === VIEW && x.list() === 'P1010001.MOV 1' && !status().play_unshown && drawn.at(-1)?.frame?.slice(0, 2).join() === '160,120', `${tag}: PLAY after a movie: ${g}, ${x.list()}, ${J(status().play_unshown)}, the view's picture ${drawn.at(-1)?.frame?.slice(0, 2)}`);
    if (!v) return;
    const a = mov.tracks.find((k) => k.type === 'soun'), [o, n] = a?.samples.at(9600) ?? [0, 0];
    ok(given || bytes.subarray(o, o + 64 * n).some((y) => y), `${tag}: the movie has the tone in its sound track: ${a?.samples.count} samples`);
    ok((g = press('ok')) === WIZARD, `${tag}: OK: ${g}`);
    for (const n of [1, 2]) {
      drawn = []; ends = [];
      if (n === 2) press('ok');
      const t0 = lab_ms();
      g = press('ok', 700);
      ok(g === PLAYING && status().movie_play.playing?.endsWith('P1010001.MOV') && status().movie_play.pictures > 10, `${tag}: Play Movie (${n}): ${g}, ${J(status().movie_play)}`);
      // (a chunk of S-MOVFILE's starts with an intra picture, a new one)
      const got = drawn.map((d) => d?.frame).filter(Boolean), avc = readAvc(bytes, v), fresh = v.samples.sync.filter((i) => i <= status().movie_play.pictures).map((i) => i - 1), off = got.map((d, k) => differs(d, avc, fresh[k] ?? 0));
      ok(got.length === fresh.length && got.length && off.every((d) => d === null), `${tag}: the plane gets each new picture of the file once: ${got[0]?.slice(0, 2)}, ${J(off)}, ${got.length} drawn, pictures ${fresh}`);
      idle(long);
      ok(ends.length === 1 && ends[0] - t0 >= long - 1 && ends[0] - t0 < long + 250 && status().movie_play.pictures === v.samples.count && status().movie_play.played === n && status().movie_play.playing === null, `${tag}: ${v.samples.count} pictures, ${long.toFixed()} ms: the end after ${ends.map((e) => (e - t0).toFixed())} ms, ${J(status().movie_play)}`);
      ok(gui() === VIEW && drawn.at(-1)?.frame?.slice(0, 2).join() === '160,120', `${tag}: after the end: ${gui()}, the view's picture ${drawn.at(-1)?.frame?.slice(0, 2)}`);
    }
    press('ok'); press('ok', 400); drawn = [];
    const had = status().movie_play.pictures;
    g = press('menu', long);
    // at once: no more pictures than the 120 ms of the key and two idle slices of 50 ms hold
    const more = status().movie_play.pictures - had, rate = v.samples.count * v.timescale / v.duration;
    ok(had > 5 && more <= Math.ceil(0.22 * rate) && g === VIEW && status().movie_play.playing === null && status().movie_play.pictures < v.samples.count && status().movie_play.played === 2 && drawn.every((d) => d?.frame?.[0] === 160), `${tag}: MENU in the movie: ${g}, ${J(status().movie_play)}, ${had} before it and ${more} more at ${rate.toFixed(1)} a second, drawn after it ${drawn.map((d) => d?.frame?.slice(0, 2))}`);
    press('play');
    ok(status().movie_play && !ca.movie_play && gui() !== VIEW, `${tag}: PLAY leaves playback: ${gui()}`);
    ok(x.pl.stand_ins_in_use().some((r) => (r.id ?? r) === 'S-MOVPLAY'), `${tag}: S-MOVPLAY is among the session's stand-ins`);
    ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
  });
  return { checks: t.checks, bad: t.bad };
}

// the picture's clock and the sound's in a session, by its keys
export async function playOldMovieControls() {
  const t = tester(), { ok } = t, tag = process.env.OM_EMU_MODEL, given = tag === 'E143', heard = [];
  const tone = new Uint8Array(4 * 288000);
  if (given) for (let i = 0, v = new DataView(tone.buffer); i < 288000; i++) { const a = Math.round(8000 * Math.sin(i * Math.PI / 25)); v.setInt16(4 * i, a, true); v.setInt16(4 * i + 2, a, true); }   // (960 Hz: no whole number of periods in a picture)
  const card = given ? [['P1010001.MOV', lab({ frames: 150, sound: { rate: 48000, channels: 2, bytes: 2, runs: [tone] } }).bytes], ['P1010002.MOV', lab({ frames: 150, sound: null }).bytes]] : null;
  await session(t, tag, [card, given ? { camapp: '1' } : {}, { onAudio: (e) => heard.push(...e.filter((x) => x.source === 'S-MOVPLAY')) }], async (x) => {
    const { s, press, gui, status } = x, now = () => s.lab.lab_time(), take = () => { x.pl.publish_audio(); return heard.splice(0); }, idle = (ms) => x.idle(ms), m = () => status().movie_play, mode = () => m()?.mode;
    if (!given) { x.pl.submit({ type: 'sound', source: { tone: 1000, level: -12 } }); x.pl.tick(); press('rec', 5000); press('rec', 1500); }
    press('play', 1200);
    if (given) press('left', 1200);                                                  // (the one with the sound)
    const bytes = PICTURE(x, 0), mov = bytes && readMov(bytes), v = mov?.tracks.find((k) => k.type === 'vide'), a = mov?.tracks.find((k) => k.type === 'soun');
    if (!ok(v && a && v.samples.count > 100, `${tag}: a movie of ${v?.samples.count} pictures with sound`)) return;
    const sync = v.samples.sync.map((i) => i - 1), sampleOf = (n) => Math.ceil(n * v.duration / v.samples.count / v.timescale * a.timescale - 1e-6), W = 'SS_PLAY_MOVIE_SLIDE/';
    // the volume first: the level the camera has, then up to the most
    press('ok'); take(); press('ok', 700);
    const low = take(), peak = (l) => Math.max(...l.map((e) => e.samples.reduce((n, y) => Math.max(n, Math.abs(y)), 0)));
    press('up', 100); const vol = gui(); press('up', 100); take(); idle(600);
    const full = take(); ok(vol === `${W}ID_ST_MOVIE_VOL`, `${tag}: UP in a movie: ${vol}`);
    ok(low.length && full.length && peak(low) > 0 && peak(low) < peak(full), `${tag}: UP makes the sound louder: ${low.length && peak(low)}, ${full.length && peak(full)}`);
    press('menu', 900); take(); idle(300);
    ok(gui() === VIEW && !m()?.playing && !take().length, `${tag}: MENU stops the movie and its sound: ${gui()}`);
    // the play from the start at the full volume: OK, and it stands
    press('ok'); take(); const t0 = now(); press('ok', 1000);
    let g = press('ok', 300), stood = m().pictures;
    const first = take(), frames = (l) => l.reduce((n, e) => n + e.samples.length / e.channels, 0), off = (l, from) => heardOff(bytes, a, l.map((e) => e.samples), from), joint = (l) => l.every((e, i) => !i || Math.abs(e.t_lab_ns - l[i - 1].t_lab_ns - l[i - 1].frames * 1e9 / e.rate) < 3);
    ok(g === `${W}ID_ST_MOVIE_PAUSE` && mode() === 'pause' && stood > 20, `${tag}: OK pauses: ${g}, ${J(m())}`);
    ok(first.length > 3 && first[0].rate === a.timescale && off(first, 0) === null && joint(first) && first[0].t_lab_ns - t0 < 3e8, `${tag}: the sound is the file's from its start on: ${frames(first)} samples, off at ${first.length && off(first, 0)}`);
    ok(off(first, sampleOf(1)) !== null, `${tag}: the control: it is not the file's a picture later`);
    ok(Math.abs(frames(first) - sampleOf(stood)) <= sampleOf(1) + 1, `${tag}: the sound stops with the picture: ${frames(first)} samples, picture ${stood}`);
    idle(800); ok(m().pictures === stood && !take().length, `${tag}: it stands, silent: ${m().pictures}`);
    // the steps
    const next = sync.find((n) => n > stood - 1), before = sync.filter((n) => n < next).at(-1);
    press('right', 500); ok(m().pictures === next + 1 && mode() === 'pause', `${tag}: RIGHT: picture ${m().pictures}, the next intra one is ${next + 1}`);
    press('left', 500); ok(m().pictures === before + 1 && !take().length, `${tag}: LEFT: picture ${m().pictures}, the one before is ${before + 1}`);
    // on, from the picture after it
    g = press('ok', 800);
    const on = take();
    ok(g === PLAYING && mode() === 'play' && m().pictures > before + 15, `${tag}: OK goes on: ${g}, ${J(m())}`);
    ok(on.length > 3 && off(on, sampleOf(before + 1)) === null && joint(on), `${tag}: with the sound of picture ${before + 2} on: off at ${on.length && off(on, sampleOf(before + 1))}`);
    // the searches (short: a movie of 4K has four intra pictures in five seconds)
    const was = m().pictures;
    g = press('right', 80); take(); idle(60);
    ok(g === `${W}ID_ST_MOVIE_FORWARD` && mode() === 'search' && m().pictures > was && sync.includes(m().pictures - 1) && !take().length, `${tag}: RIGHT in a play: ${g}, ${J(m())}`);
    const far = m().pictures;
    g = press('left', 480);
    ok(g === `${W}ID_ST_MOVIE_REWIND` && m().pictures < far && sync.includes(m().pictures - 1) && !take().length, `${tag}: LEFT: ${g}, ${J(m())} after ${far}`);
    g = press('ok', 300); ok(g === `${W}ID_ST_MOVIE_PAUSE` && mode() === 'pause', `${tag}: OK in a search: ${g}, ${J(m())}`);
    press('ok', 300); g = press('menu', 900);
    ok(g === VIEW && !m()?.playing, `${tag}: MENU: ${g}`);
    ok(x.pl.stand_ins_in_use().some((r) => (r.id ?? r) === 'A-MOVSOUND'), `${tag}: A-MOVSOUND is among the session's stand-ins`);
    ok(!Object.keys(CONTROLS).some((id) => x.ca.play_unanswered?.[id]) && !x.ca.play_unanswered?.[241], `${tag}: no request unanswered: ${J(x.ca.play_unanswered)}`);
    // the volume where the lab has no sound to set: named, not answered in silence
    let missed = 0;
    const named = (what) => { missed += 1; x.pl.publish_status(); ok(x.pl.status_doc.play_unanswered?.[241] === missed, `${tag}: ${what}: setVolume is counted as not answered, ${missed}: ${J(x.ca.play_unanswered)}`); };
    if (given) {
      press('right', 1200); press('ok'); take(); press('ok', 500);
      ok(m()?.playing?.endsWith('P1010002.MOV') && !take().length, `${tag}: a movie without sound plays: ${J(m())}`);
      press('up', 200); ok((g = gui()) === `${W}ID_ST_MOVIE_VOL`, `${tag}: UP in it: ${g}`); named('UP in a movie without sound');
      press('menu', 900);
    }
    if (VIEW_VOLUME.has(tag)) { g = press('down', 300); ok(g === 'SS_PLAY_SINGLE/ID_ST_PLAYVOLUME_SETTING', `${tag}: DOWN in the view: ${g}`); named('DOWN in the view'); }
    ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
  });
  return { checks: t.checks, bad: t.bad };
}

export async function playOldMovieRefusal() {
  const t = tester(), { ok } = t, tag = process.env.OM_EMU_MODEL;
  await session(t, tag, [[['P1010001.MOV', buildMov({ thumb: thumbOf(COLOURS), screen: screenOf(COLOURS) })]]], async (x) => {
    const g = x.press('play', 1200);
    ok(g === VIEW && !x.status().play_unshown, `${tag}: a High profile movie's view: ${g}, ${J(x.status().play_unshown)}`);
    x.press('ok');
    const e = await (async () => { try { x.press('ok'); } catch (err) { return err; } return null; })();
    ok(/S-MOVPLAY: DCIM\/\w+\/P1010001\.MOV: picture 1: profile_idc 100/.test(e?.message ?? ''), `${tag}: Play Movie on it: ${e?.message}`);
  });
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'session', parts = { units: [movieFileUnits, moviePlayerUnits, movieControlUnits, movieLayoutUnits], session: [playOldMovieSession], controls: [playOldMovieControls], refusal: [playOldMovieRefusal] };
  if (!parts[which]) { console.error(`test_playoldmovie.mjs: ${which}: not units, session, controls or refusal`); process.exit(2); }
  let bad = 0;
  for (const f of parts[which]) {
    const r = await f();
    console.log(`a movie in playback without the play module (${which === 'units' ? f.name : `${process.env.OM_EMU_MODEL ?? 'E143'}, ${which}`}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
