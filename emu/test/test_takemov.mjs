// A recording's frames from TAKE_MOV itself (--lv-frames on with --mvr native; src/lab/take.mjs S-THRSRC,
// src/lab/mvrec.mjs; docs/hle-gaps/4.2.md 4.2.23) on this body (OM_EMU_MODEL; E143, E146, E147), with a card of the
// test's own:
//     live view    at P and at Movie MVR_MAIN has every frame from TAKE_MOV's begin, more of them than its core's
//                  pool has records, and none is the lab's (H-MVRFRAME)
//     recordings   4 s at the body's own quality, then 1.5 s at each of two others (E147: three), in the session's own
//                  waits and idle slices of 50 ms: the frames that reach MVR_MOVIE are the recording's length in lab time
//                  (S-MOVFRAMES' count, not written) but for its start and the frame or two the lab is late with, no
//                  fewer after 4 s than after 2, each with the drive code of its size and the rate; the movie module
//                  counts them itself (its copy, its time code: S-MOVFRAMES writes neither), and the recorder ends by
//                  itself, back in the movie's standby; each leaves a file (S-MOVFILE's; from 27 frames)
//     E147, at P   REC there records too, before MVR_MAIN is in the movie's standby: S-TAKEREQ answers its command 16,
//                  MVR records nothing, and the count and the time code are S-MOVFRAMES'; before and after the others
//     back at P    the frames change their kind, and MVR_MAIN its state
//     controls     --lv-frames off: a recording of 2 s has two frames and S-MOVFRAMES' count. The mutant
//                  movie-one-slice (no stop for a frame inside a slice): it has a third of its frames too few or more
//     refused      a recording at the size code 3 and one of 120 frames a second, which MVR does not end, by name at REC,
//                  with --lv-frames on and off
//     node emu/test/test_takemov.mjs
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { movFrames, movTimecode } from '../src/lab/camapp.mjs';
import { formatCard } from '../host/card.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readMov } from '../refs/mov.mjs';
import { open } from './test_movrec.mjs';

const STATE = MODEL === 'E143' ? { still: 2, movie: 16, rec: 18 } : { still: 2, movie: 6, rec: 8 };
// the codes MVR takes for a size (0x5043292c, D; src/lab/mvrec.mjs FRAME_CODES: the lower one)
const CODES = { 3: 2, 6: 2, 8: 8, 9: 9 }, FPS = { 23: 24000 / 1001, 24: 24, 30: 30000 / 1001, 60: 60000 / 1001 };
const SETTING = { mode: 61473, rate: 61537, size: 61489 }, READ = A(0x500417DA), WRITE = A(0x5004188B), BEGIN = A(0x5042D793);
const POOL = 32;                          // CPU 2's records of this size (0x500032a9, D)

export async function takemovRecording() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const start = async (through_frames, extra = {}) => {
    const { card } = await formatCard(), x = await open({ mvr: 'native', through_frames, ...extra }, card), { s, lab, ca, key } = x;
    const idle = (ms) => s.wait(ms);
    const turn = (name) => {
      if (MODEL === 'E147') s.switch_input('still_movie', name === 'MOVIE' ? 1 : 2);
      else s.switch_input('mode_dial', s.status().mode_dial_positions.map((p) => p.name).indexOf(name));
      ca.pump(); idle(1500);
    };
    const press = (k, ms) => { key(k, 'down'); idle(100); key(k, 'up'); idle(ms); };
    const read = (id, d1 = 0) => { const v = lab.call(READ, { d0: id, d1, a0: 0 }, null, null, 2000000).d0 & 0xFFFF; s.settle('test: a setting'); return v; };
    const set = (id, d1, v) => { lab.call(WRITE, { d0: id, d1, a0: 0, a1: v }, null, null, 2000000); s.settle('test: a setting'); };
    idle(500);
    return { ...x, card, idle, slices: x.idle, turn, press, read, set, mv: s.cpu2.mvrec };
  };
  const encoded = (mv, from) => mv.log.filter(([t, what]) => t >= from && what === 'a recorded frame to MVR_MOVIE').map(([t]) => t);
  let x = null;
  try {
    x = await start(true);
    const { pl, lab, ca, turn, press, read, set, mv } = x, sim = lab.sim, M = movFrames(), T = movTimecode(), used = () => pl.stand_ins_in_use();
    const u32 = (a) => sim.u32(a) >>> 0, begun = [];
    // each frame's begin: the call's return address (in the firmware, not the lab's own call), the code, the rate, the kind
    lab.observe(BEGIN, (l, r) => {
      const a = r.a0 >>> 0;
      begun.push({ t: l.lab_time(), own: (r.mdr >>> 28) === 6, code: u32(a + 4), rate: sim.read(a + 24, 1)[0], movie: sim.read(a + mv.movie_at, 1)[0] });
    }, 'test: a frame begun');
    const at = () => JSON.stringify(mv.status());
    x.idle(2000);                          // (at a still's kind one frame a tick, 50 ms)
    ok(mv.main_state() === STATE.still && begun.length > POOL && begun.every((f) => f.own && !f.movie), `P: ${begun.length} frames, ${at()}`);
    let recordings = 0;
    // E147's REC at P: not MVR's recording (mvrec.mjs takes), so S-MOVFRAMES counts it
    const at_stills = (name) => {
      const encoded = mv.encoded, writes = ca.movframes_writes;
      press('rec', 1900);
      const m = ca.movframes, raw = u32(T.raw), want = ca.movie_frames() * (m.code >= 50 ? 0.5 : 1);
      ok(ca.filming() && mv.declined && mv.encoded === encoded && ca.movframes_writes > writes && want > 25 && m.tc && Math.abs(raw - m.tc.first - want) <= 2,
        `${name}: ${at()}, ${ca.movframes_writes - writes} writes, the time code ${m.tc?.first} to ${raw} at ${want} frames`);
      press('rec', 3000); recordings += 1;
      ok(!ca.filming() && mv.main_state() === STATE.still && used().includes('S-MOVFRAMES'), `${name}, its end: ${at()}`);
      return ca.movframes_writes;
    };
    const written = MODEL === 'E147' ? at_stills('REC at P') : 0;
    begun.length = 0;
    turn('MOVIE');
    const lv = begun.filter((f) => f.movie);
    ok(mv.main_state() === STATE.movie && lv.length > POOL && lv.every((f) => f.own), `the dial's Movie: ${lv.length} frames, ${at()}`);
    const mode = read(SETTING.mode);
    // (E147 leaves out 24 at a size but 9, 0x504524cd; its own quality is at 29.97)
    for (const q of [null, { size: 6, rate: 23 }, { size: 9, rate: 24 }, ...(MODEL === 'E147' ? [{ size: 8, rate: 60 }] : [])]) {
      if (q) { set(SETTING.rate, mode, q.rate); set(SETTING.size, mode, q.size); ca.pump(); x.idle(500); }
      const size = read(SETTING.size, mode), rate = read(SETTING.rate, mode) & 0xFF, name = `size ${size} at ${rate}`, from = lab.lab_time(), fps = FPS[rate];
      press('rec', q ? 1400 : 1900); recordings += 1;
      const writes = ca.movframes_writes;
      // the frames short of the recording's length, but for what the lab is late with now: at most those of its start,
      // before the first one reaches MVR_MOVIE
      const count = (when) => {
        const m = ca.movframes, got = encoded(mv, from), now = lab.lab_time(), first = (got[0] - m.t0) / 1e6;
        const late = Math.max(0, (now - ca.take.through_rq.next) / 1e6), want = ca.movie_frames(), short = want - got.length - late / 1000 * fps;
        ok(Math.abs(m.fps - fps) < 1e-9 && first < 150 && late < 100 && short > -1.5 && short < first / 1000 * fps + 1.5 && now - m.t0 > when * 1e6,
          `${name} after ${((now - m.t0) / 1e9).toFixed(3)} s: ${got.length} frames of ${want} (${m.fps}), the first at ${first?.toFixed(1)} ms, ${late.toFixed(1)} ms late: ${short.toFixed(2)} short`);
        return got;
      };
      count(q ? 1400 : 1900);
      if (!q) x.slices(2000);              // (the player's idle slices, 50 ms too)
      const got = q ? encoded(mv, from) : count(3900), recording = mv.main_state(), copy = u32(M.copy + M.frames_at), raw = u32(T.raw), now = lab.lab_time();
      ok(recording === STATE.rec, `${name}: the recorder's state ${recording}`);
      press('rec', 1500);
      const m = ca.movframes, all = encoded(mv, from), frames = begun.filter((f) => f.t >= got[0] && f.t <= now);
      const nominal = rate === 23 ? 24 : rate, odd = frames.find((f) => !f.own || !f.movie || f.code !== CODES[size] || f.rate !== nominal);
      ok(frames.length >= got.length - 2 && !odd, `${name}: ${frames.length} frames begun, ${JSON.stringify(odd)}`);
      ok(Math.abs(copy - got.length) <= 1 && Math.abs(raw - m.tc.first - (rate >= 50 ? got.length / 2 : got.length)) <= 1, `${name}: the movie module's own count ${copy} and time code ${m.tc?.first} to ${raw} at ${got.length} frames`);
      ok(mv.main_state() === STATE.movie && mv.movie_state() === 0 && all.length >= got.length && ca.movframes_writes === writes, `${name}: the end: ${at()}, S-MOVFRAMES' writes ${writes} to ${ca.movframes_writes}`);
    }
    ok(mv.frames === 0 && ['S-THRSRC', 'A-THRSRC-3', 'S-MVRIMG'].every((n) => used().includes(n)) && used().includes('S-MOVFRAMES') === written > 0 && !used().includes('H-MVRFRAME'), `the stand-ins: ${used()}`);
    turn('P');
    ok(mv.main_state() === STATE.still && begun.at(-1).movie === 0, `back at P: ${at()}`);
    if (written) at_stills('REC at P again');
    // the files, S-MOVFILE's: one for each recording
    const v = openVolume((lba, len) => x.card.read(lba, len)), files = [];
    const walk = (dir) => {
      for (const e of v.list(dir)) {
        if (e.name === '.' || e.name === '..') continue;
        if (e.dir) walk(e.cluster); else if (e.name.endsWith('.MOV')) { readMov(Uint8Array.from(v.data(e))); files.push(e.name); }
      }
    };
    walk(undefined);
    ok(files.length === recordings, `the files: ${files}`);
  } catch (e) { bad.push(`the frames of TAKE_MOV: ${(e.stack ?? String(e)).slice(0, 1200)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* ended by an error above */ }
  try {
    x = await start(false);
    const { pl, ca, turn, press, mv } = x;
    turn('MOVIE'); press('rec', 1900); press('rec', 1500);
    ok(mv.encoded === 2 && ca.movframes_writes > 0 && ['S-MOVFRAMES', 'H-MVRFRAME'].every((n) => pl.stand_ins_in_use().includes(n)), `the control, --lv-frames off: ${JSON.stringify(mv.status())}, ${ca.movframes_writes} writes`);
  } catch (e) { bad.push(`the control: ${(e.stack ?? String(e)).slice(0, 1200)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* ended by an error above */ }
  try {
    x = await start(true, { x_mutant: 'movie-one-slice' });
    const { ca, turn, press, mv } = x, from = x.lab.lab_time();
    turn('MOVIE'); press('rec', 1900);
    const got = encoded(mv, from).length, want = ca.movie_frames();
    ok(want > 55 && got < want * 0.7, `the control, no stop inside a slice: ${got} frames of ${want}`);
  } catch (e) { bad.push(`the control, one slice: ${(e.stack ?? String(e)).slice(0, 1200)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* ended by an error above */ }
  for (const through of [true, false]) {
    for (const [what, prepare, want] of [
      ['the size code 3', ({ read, set }) => set(SETTING.size, read(SETTING.mode), 3), /S-MVRIMG: a recording at the size code 3 does not end/],
      ['120 a second', ({ set }) => set(SETTING.mode, 0, 8), /S-MVRIMG: a recording of 120 frames a second/]]) {
      let err = null, ready = null;
      try {
        x = await start(through);
        x.turn('MOVIE'); prepare(x); x.ca.pump(); x.idle(500);
        ready = x.mv.main_state();
        x.press('rec', 1000);
      } catch (e) { err = e.message; }
      ok(ready === STATE.movie && want.test(err ?? ''), `${what} refused at REC, --lv-frames ${through ? 'on' : 'off'}: state ${ready}, ${err?.slice(0, 300) ?? 'recorded'}`);
      try { x?.pl.close_session(); } catch { /* ended by the refusal */ }
    }
  }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await takemovRecording();
  console.log(`a recording's frames from TAKE_MOV on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((v) => console.log('  ', v));
  process.exit(r.bad.length ? 1 : 0);
}
