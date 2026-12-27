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
//                       the control: an image with the sender's request changed has none
//   playOldMovieSession the process's model, one of the 16 bodies, or E143 with control camapp 1 (whose recording leaves no
//                       file there: one of the lab's is on the card): a movie by REC, PLAY: its view, with the small picture of
//                       its file; OK, OK: Play Movie. The live-view plane gets the file's first picture (refs/mov.mjs), the
//                       movie lasts as long as its pictures, the GUI reaches ID_ST_PLAY_MOVIE and is back at the view after
//                       the end, twice; MENU in a movie ends it at once and nothing is drawn over the view
//   playOldMovieRefusal (E144) a movie of another form (High profile): its view is shown, Play Movie stops the session by
//                       S-MOVPLAY's name
//   OM_EMU_MODEL=E144 node emu/test/test_playoldmovie.mjs [units|session|refusal]     (exit 1 on a failure)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMov, readAvc } from '../refs/mov.mjs';
import { movFile, pieces } from '../src/lab/movfile.mjs';
import { jpegOfFrame } from '../src/lab/jpeg.mjs';
import { MovieError, MoviePictures, MoviePlayer, movieRecord, movieState, readMovie, timeCode, CBS_END_PLAY_MOVIE, CBS_START_PLAY_MOVIE, CBS_UPDATE_PLAY_TIME } from '../src/lab/playmovie.mjs';
import { notRun } from './testrun.mjs';
import { buildMov, screenOf, thumbOf } from './test_playmovie.mjs';
import { MIXED_BODIES, openMixed } from './test_playmixed.mjs';

export const OLD_MOVIE_BODIES = [...MIXED_BODIES, 'E143'];
const EMU = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VIEW = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE', PLAYING = 'SS_PLAY_MOVIE_SLIDE/ID_ST_PLAY_MOVIE', WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY';
const tester = () => { const bad = []; let checks = 0; return { bad, get checks() { return checks; }, ok: (c, what) => { checks++; if (!c) bad.push(what); } }; };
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
    ok(o.sound === null ? m.sound === null : m.sound.rate === 48000 && m.sound.channels === 2, `${what}: the sound ${J(m.sound)}`);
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
// under camapp 3, u32 words): the start's, and those once a second and at the end. The second state came with the
// position 48 there, two pictures on, for the notify runs behind the display; the lab's with the first picture, 0
const words = (s) => Uint8Array.from(s.match(/../g).map((x) => parseInt(x, 16)));
const START = words('00000000000000000300000000000000080700000000000000000000000001000100070002000000'), AT = (sec, at) => words(`000000000000000003000000${sec}08070000${at}0000000000000000000000000200000000000000`.slice(0, 80));
export function moviePlayerUnits() {
  const t = tester(), { ok } = t, { bytes } = lab(), m = readMovie(bytes), T0 = 5e9;
  const run = (cuts, byte = false) => {
    const p = new MoviePlayer(bytes, m, { byte }), out = [];
    for (const ms of cuts) { for (const s of p.run(T0 + ms * 1e6)) out.push({ ms, ...s }); }
    return { p, out, states: out.filter((s) => s.state) };
  };
  const every = Array.from({ length: 311 }, (_, i) => 10 * i), a = run(every);
  const want = [[0, CBS_START_PLAY_MOVIE, START], [0, CBS_UPDATE_PLAY_TIME, AT('00000000', '00000000')], [1000, CBS_UPDATE_PLAY_TIME, AT('01000000', '58020000')], [2000, CBS_UPDATE_PLAY_TIME, AT('02000000', 'b0040000')],
    [3000, CBS_UPDATE_PLAY_TIME, AT('02000000', 'f0060000')], [3000, CBS_END_PLAY_MOVIE, AT('02000000', 'f0060000')]];
  ok(a.states.length === want.length && want.every(([ms, cbs, b], i) => a.states[i].ms === ms && a.states[i].cbs === cbs && same(a.states[i].state.subarray(0, 40), b)), `the states: ${a.states.map((s) => `${s.ms} ms ${s.cbs} ${Buffer.from(s.state.subarray(0, 40)).toString('hex')}`).join('; ')}`);
  ok(a.states.filter((s) => s.end).length === 1 && a.states.at(-1).end && a.p.done && a.p.shown === 75 && a.out.filter((s) => s.show).map((s) => s.ms).join() === '0,520,1040,1560,2080,2600' && !a.p.run(T0 + 9e9).length,
    `the end once, after ${a.p.shown} pictures, new ones at ${a.out.filter((s) => s.show).map((s) => s.ms)} ms`);
  const p = new MoviePlayer(bytes, m, { byte: false });
  ok([0, 39, 40, 999, 1000, 2999].map((ms) => { p.run(T0 + ms * 1e6); return p.shown; }).join() === '1,1,2,25,26,75' && !p.done, 'each picture at its own time');
  const once = run([0, 60000]);
  ok(once.states.length === want.length && once.states.every((s, i) => same(s.state, a.states[i].state)), 'a clock that comes once more, after the end: every state');
  // the bodies before the OM-3: the kind of the time code is a byte, turned round in the state and not in the record
  const old = movieState(m, 0, { start: true, byte: true }), dropped = { ...m, timecode: { ...m.timecode, drop: true } };
  ok(old[36] === 1 && movieState(dropped, 0, { byte: true })[36] === 2 && movieState(dropped, 0, { byte: false })[36] === 1, `the state's kind: ${old[36]}`);
  // the record E143's native module gave for a file of 1280 x 720 (X): the same words here for this one's size
  const at = { code: 760, byte: false, type: 732, bytes: 788, total: 800 }, size = 2 ** 20 + 916 * 1024 + 213, r = movieRecord({ ...m, size: [1280, 720] }, size, at), v = new DataView(r.buffer), u = (o) => v.getUint32(o, true).toString(16);
  ok([[16, '2d00500'], [52, '19'], [56, '1'], [732, '800'], [760, '10000'], [764, '70001'], [768, '2'], [792, '3940001'], [796, 'd5'], [800, '3']].every(([o, x]) => u(o) === x), `the record: ${[16, 52, 56, 732, 760, 764, 768, 792, 796, 800].map(u)}`);
  const few = movieRecord(m, size, { code: 752, byte: true, type: 720, bytes: null, total: null });
  ok(few[720] === 0 && few[721] === 8 && few[760] === 2 && few.subarray(764).every((x) => !x), 'a build whose record has no size and no length gets none');
  return { checks: t.checks, bad: t.bad };
}

// the record's layout on each body: [the time code, a byte or a word behind it, the image type, the size, the length], D
const LATE = [760, false, 732, 788, 800], WIDE = [764, true, 732, null, null], FEW = [752, true, 720, null, null];
const LAYOUTS = { E143: LATE, E146: LATE, E147: LATE, E148: LATE, E144: [760, true, 732, 780, 796], E139: [760, true, 732, null, null], E134: WIDE, E125: WIDE, E145: WIDE, E129: WIDE, E132: WIDE,
  E137: FEW, E142: FEW, E140: FEW, E133: FEW, E130: FEW, E118: FEW, E120: FEW, E122: FEW };
export async function movieLayoutUnits() {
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
    if (code === 'E143') {
      const other = img.slice();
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
    ok(had > 5 && g === VIEW && status().movie_play.playing === null && status().movie_play.pictures < v.samples.count && status().movie_play.played === 2 && drawn.every((d) => d?.frame?.[0] === 160), `${tag}: MENU in the movie: ${g}, ${J(status().movie_play)}, ${had} before it, drawn after it ${drawn.map((d) => d?.frame?.slice(0, 2))}`);
    press('play');
    ok(status().movie_play && !ca.movie_play && gui() !== VIEW, `${tag}: PLAY leaves playback: ${gui()}`);
    ok(x.pl.stand_ins_in_use().some((r) => (r.id ?? r) === 'S-MOVPLAY'), `${tag}: S-MOVPLAY is among the session's stand-ins`);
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
  const which = process.argv[2] ?? 'session', parts = { units: [movieFileUnits, moviePlayerUnits, movieLayoutUnits], session: [playOldMovieSession], refusal: [playOldMovieRefusal] };
  if (!parts[which]) { console.error(`test_playoldmovie.mjs: ${which}: not units, session or refusal`); process.exit(2); }
  let bad = 0;
  for (const f of parts[which]) {
    const r = await f();
    console.log(`a movie in playback without the play module (${which === 'units' ? f.name : `${process.env.OM_EMU_MODEL ?? 'E143'}, ${which}`}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
