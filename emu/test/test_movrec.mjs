// The movie recorder's tasks on CPU 2 (src/lab/cpu2.mjs H-CPU2TASKS, K-CFLUSH2; docs/hle-gaps/4.3.md 4.3.90, 4.3.112), in
// default sessions of E143, E146 and E147 (OM_EMU_MODEL):
//   movrecStart  MVR_ENC (0x2008) and MVR_MOVIE (0x2003) are started after the other tasks of the boot stages, in USTART5's
//                order, each with the entry its start site's id word names, and each waits where its own code waits: the
//                return address of its loop's receive (MVR_ENC) or flag wait (MVR_MOVIE) is on its stack, and the bytes
//                before that address are the call. Two seconds of live view and a shot later both still wait there and
//                have touched no device: no command reaches them, since S-TAKEREQ answers MOV_COMMAND.
//                The control: neither has the other's return address on its stack.
//                K-CFLUSH2: the half of the cross-core cache flush that the calling core posts to the others
//                (0x500486c5), posted by the test to core 2 and called by it on CPU 0, runs through on both and clears
//                its entry's byte (+45), each with one flush from 0x500486d9 recorded.
//                The control: the same flush called on CPU 0 from any other address still stops the session (K-CFLUSH)
//   movrecNative --mvr native (src/lab/mvrec.mjs: H-MVRFRAME, S-MVRIMG, S-MVRAVM, S-MVRTHUMB): the start at P takes
//                MOV_COMMAND 1 to MVR_MAIN, which ends in state 2; the dial's Movie leads to state 16 (6 on E146 and E147) with no MOV_COMMAND and
//                back at P to 2; a shot leaves 2 and one picture; playback and back at Movie send commands 2 and 1, both
//                MVR_MAIN's, and end in 16. Then two recordings of about two seconds: each REC goes through 17 (7) and
//                MVR_MOVIE's 13 (1), whose cache flush is recorded, to 18 (8) and 14 (2), and each REC again back to 16
//                and 0, with 16, 26, 17 and 23 all MVR_MAIN's and AVM asked for its init, run, stop and free once each;
//                each leaves a .MOV of its own on the card (S-MOVFILE's), read back independently, as long as the time
//                between api_movie's start and stop. The lab writes none of these states (it has no write of them:
//                mvrec.mjs only reads the contexts). In the second the eye sensor and the LV key each change the
//                display: command 18, MVR_MAIN's, and the recording goes on
//                The controls: while AVM's answers are held back the first recording waits in 17 and 13 with no
//                recorded frame, and while the frame at MVR_MOVIE's note 2 is held back the second waits in 17 and 14;
//                each goes on when it is let through
//                The control: with no frame of the new kind (mode_update off) the dial's Movie leaves state 2.
//                The control: a default session's MVR_MAIN and MVR_MOVIE stay in state 0 at the same place, S-TAKEREQ
//                answering, and neither stand-in is in use
//                The rules (src/fw/facts-rec.mjs): frameFormat and movieStart read their places on E146 and E147 and none
//                on E143. The controls: a second place is refused, and with the places' bytes changed there is none
//                Refused by name: without TAKE and CPU 2 native. With the through image's own frames
//                (S-THRSRC): test_takemov.mjs
//   node emu/test/test_movrec.mjs [--tasks] [--native]
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { NativeKernel } from '../src/lab/kernel.mjs';
import { runtime } from '../src/lab/hle.mjs';
import { MvRec } from '../src/lab/mvrec.mjs';
import { formatCard } from '../host/card.mjs';

const h = (v) => '0x' + (v >>> 0).toString(16);
// [name, the id word, the entry, the length of the entry's code up to its wait's return address] (D on the three bodies)
const TASKS = [['MVR_ENC', A(0x600435F6), A(0x5045A26E), 0x29], ['MVR_MOVIE', A(0x600435EC), A(0x50466406), 0x37]];
const XCPU_POST = A(0x50035AFD), FLUSH_JOB = A(0x500486C5), FLUSH = A(0x5004E68A), FLUSH_RETURN = A(0x500486D9);

// MVR_MAIN's states: the stills' through, the movie's, the recording's start, the recording; MVR_MOVIE's with a recording
// prepared and with one running
const STATE = MODEL === 'E143' ? { still: 2, movie: 16, start: 17, rec: 18, prepared: 13, runs: 14 }
  : { still: 2, movie: 6, start: 7, rec: 8, prepared: 1, runs: 2 };
const AVM = { init: 0x1001, run: 0x1002, stop: 0x1003, free: 0x1004 };

// card: a card of the test's own (host/card.mjs), or null for the player's default
export async function open(extra = {}, card = null) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...(card && { card: { open: () => card, save() {} } }) };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...extra }, env);
  pl.through_frames = !!extra.through_frames;
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, v) => { s.key(k, v); ca.pump(); };
  return { pl, s, lab, ca, idle, key };
}

export async function movrecStart() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  let x = null;
  try {
    x = await open();
    const { pl, s, lab, ca, idle, key } = x, sim = lab.sim, c2 = s.cpu2, k2 = new NativeKernel(lab, 2);
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    // the 128 words above the task's saved sp hold the run-time address at
    const onStack = (id, at) => {
      const sp = sim.u32(k2.tcb(id) + 24) >>> 0;
      return Array.from({ length: 128 }, (_, k) => sim.u32(sp + 4 * k) >>> 0).includes(runtime(at));
    };
    const rows = TASKS.map(([name, word, entry, len]) => ({ name, id: u16(word), entry, ret: entry + len }));
    const waits = () => rows.map((r) => (k2.state(r.id) & 0xF) === 4 && onStack(r.id, r.ret));
    ok(JSON.stringify(c2.status().tasks.slice(-2)) === JSON.stringify(rows.map((r) => [h(r.id), r.name])) && rows.every((r) => k2.entry(r.id) === r.entry),
      `the last two CPU 2 tasks started: ${JSON.stringify(c2.status().tasks)}, want ${JSON.stringify(rows.map((r) => [h(r.id), r.name]))}`);
    // the wait's return address follows a call: MVR_ENC's is a call d16 (cd, five bytes), MVR_MOVIE's a call d32 (dd, seven)
    const calls = rows.map((r, k) => sim.read(runtime(r.ret) - [5, 7][k], 1)[0]);
    ok(calls[0] === 0xCD && calls[1] === 0xDD && waits().every(Boolean), `both wait at their own sites: ${waits()}, the calls' first bytes ${calls.map(h)}`);
    ok(!onStack(rows[0].id, rows[1].ret) && !onStack(rows[1].id, rows[0].ret), 'the control: neither task waits at the other\'s site');
    idle(2000);
    const pics = ca.card_images();
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2500);
    const dev = rows.map((r) => c2.run_devices.get(h(r.id)) ?? null);
    ok(ca.card_images() === pics + 1 && waits().every(Boolean) && dev.every((d) => d === null) && pl.stand_ins_in_use().includes('S-TAKEREQ') && !c2.flushes.length,
      `after live view and a shot (${ca.card_images() - pics}): waiting ${waits()}, device accesses ${JSON.stringify(dev)}, flushes ${JSON.stringify(c2.flushes)}`);
    // K-CFLUSH2 on core 2 (posted as the flush's loop posts it: d0 the core, a0 the job, a1 its entry), then on CPU 0
    const entry = () => { const a = lab.alloc(new Uint8Array(48), 4); sim.write(a + 45, new Uint8Array([1])); return a; };
    const there = entry(), here = entry(), byte = (a) => sim.read(a + 45, 1)[0];
    lab.call(XCPU_POST, { d0: 2, a0: runtime(FLUSH_JOB), a1: there }, null, null, 200000);
    idle(5);
    const two = c2.flushes.map(([from]) => from);
    ok(byte(there) === 0 && JSON.stringify(two) === JSON.stringify([h(FLUSH_RETURN)]), `the flush on core 2: the entry's byte ${byte(there)}, recorded ${JSON.stringify(c2.flushes)}`);
    lab.calls(FLUSH_JOB, { a0: here }, undefined, undefined, 200000);
    ok(byte(here) === 0 && JSON.stringify(c2.flushes.slice(1)) === JSON.stringify([[h(FLUSH_RETURN), 'CPU 0']]), `the flush on CPU 0: the entry's byte ${byte(here)}, recorded ${JSON.stringify(c2.flushes)}`);
    ok(pl.stand_ins_in_use().includes('K-CFLUSH2'), 'K-CFLUSH2 is among the session\'s stand-ins');
    let err = null;
    try { lab.call(FLUSH, null, null, null, 200000); } catch (e) { err = e.message; }
    ok(err !== null && /K-CFLUSH/.test(err), `the control: a flush from another address on CPU 0 is refused: ${err?.slice(0, 200)}`);
  } catch (e) { bad.push(`the recorder's tasks: ${e.message.slice(0, 800)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* the refused flush may have ended it */ }
  return { checks, bad };
}

// facts-rec.mjs frameFormat and movieStart on this body: [frameFormat, its place, movieStart, its places] (D)
const RULES = {
  E143: [null, 0, null, []],
  E146: [{ format: 0x5042A18D, at: 718 }, 0x506C0A53, { send: 0x50453384, flag: 4067 }, [0x50453000]],
  E147: [{ format: 0x50438492, at: 718 }, 0x506E2218, { send: 0x50461AF0, flag: 4095 }, [0x50461747, 0x504619CE]],
};
async function rules(ok) {
  const { loadImage } = await import('../checks/lib/env.mjs'), { frameFormat, movieStart } = await import('../src/fw/facts-rec.mjs');
  const img = new Uint8Array(loadImage()), off = (a) => a - 0x50000000, js = JSON.stringify, [format, fAt, start, sAt] = RULES[MODEL];
  const thrown = (f, i) => { try { return `gave ${js(f(i))}`; } catch (e) { return e.message; } };
  const edit = (f) => { const c = img.slice(); f(c); return c; }, spare = img.length - 0x100;
  ok(js(frameFormat(img)) === js(format) && js(movieStart(img)) === js(start), `the rules: ${js(frameFormat(img))}, ${js(movieStart(img))}`);
  if (!format) return;
  ok(frameFormat(edit((c) => { c[off(fAt) + 5] = 0; })) === null && movieStart(edit((c) => { for (const a of sAt) c[off(a) + 5] = 2; })) === null, 'the control: no place, no rule');
  const two = edit((c) => c.set(img.subarray(off(fAt), off(fAt) + 17), spare));
  ok(/^frameFormat: 2 places/.test(thrown(frameFormat, two)), `the control, two formats: ${thrown(frameFormat, two)}`);
  // (the same send with another flag is a second answer)
  const other = edit((c) => { const o = spare, a = off(sAt[0]); c.set(img.subarray(a, a + 10), o); c[o + 2] ^= 1; c[o + 10] = 0xDD; new DataView(c.buffer).setInt32(o + 11, off(start.send) - o - 10, true); });
  ok(/^movieStart: 2 places/.test(thrown(movieStart, other)), `the control, two starts: ${thrown(movieStart, other)}`);
}

export async function movrecNative() {
  const bad = [];
  let checks = 0, main = null, movie = null, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  try { await rules(ok); } catch (e) { bad.push(`the rules: ${e.message}`); checks++; }
  // still / movie: E147's switch 0x1909 (1 movie, 2 stills), the others' mode dial
  const turn = ({ s, ca, idle }, name) => {
    const names = s.status().mode_dial_positions.map((p) => p.name);
    if (MODEL === 'E147') s.switch_input('still_movie', name === 'MOVIE' ? 1 : 2);
    else s.switch_input('mode_dial', names.indexOf(name));
    ca.pump(); idle(1500);
  };
  const press = ({ key, idle }, k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(1600); };
  for (const [extra, want] of [[{ take: 'stand-in' }, /--mvr native: needs/], [{ cpu2: 'stand-in' }, /--mvr native: needs/], [{ mvr: 'on' }, /stand-in, native or avm/]]) {
    let err = null;
    try { (await open({ mvr: 'native', ...extra })).pl.close_session(); } catch (e) { err = e.message; }
    ok(want.test(err ?? ''), `the control, ${JSON.stringify(extra)}: ${err?.slice(0, 200) ?? 'opened'}`);
  }
  try {
    const { card } = await formatCard();
    x = await open({ mvr: 'native' }, card);
    const { pl, s, ca, idle, key } = x, mv = s.cpu2.mvrec, take = ca.take;
    const sent = () => take.requests.filter((q) => q.queue === mv.queues.commands).map((q) => `${q.command} ${q.answer.startsWith('native') ? 'MVR_MAIN' : 'S-TAKEREQ'}`);
    const at = () => JSON.stringify({ ...mv.status(), sent: sent() });
    idle(500);
    ok(mv.main_state() === STATE.still && sent().join() === '1 MVR_MAIN' && ['H-MVRFRAME', 'S-MVRIMG'].every((n) => pl.stand_ins_in_use().includes(n)), `the start at P: ${at()}`);
    mv.mode_update = () => {};
    turn(x, 'MOVIE');
    ok(mv.main_state() === STATE.still, `the control, no frame of the new kind: ${at()}`);
    turn(x, 'P');
    delete mv.mode_update;
    turn(x, 'MOVIE');
    ok(mv.main_state() === STATE.movie && sent().join() === '1 MVR_MAIN', `the dial's Movie: ${at()}`);
    turn(x, 'P');
    ok(mv.main_state() === STATE.still && sent().join() === '1 MVR_MAIN', `back at P: ${at()}`);
    const pics = ca.card_images();
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2500);
    ok(ca.card_images() === pics + 1 && mv.main_state() === STATE.still, `a shot: ${ca.card_images() - pics} pictures, ${at()}`);
    turn(x, 'MOVIE');
    const n = sent().length;
    press(x, 'play');
    const stopped = mv.main_state();
    key('s1', 'down'); idle(300); key('s1', 'up'); idle(1600);
    ok(stopped === 0 && mv.main_state() === STATE.movie && sent().slice(n).join() === '2 MVR_MAIN,1 MVR_MAIN', `playback (state ${stopped}) and back at Movie: ${at()}`);
    // two recordings; what each start waits for is held back first (the controls), then let through
    const { openVolume } = await import('../refs/volume.mjs'), { readMov } = await import('../refs/mov.mjs');
    const movies = () => {
      const v = openVolume((lba, len) => card.read(lba, len)), out = [];
      const walk = (dir) => { for (const e of v.list(dir)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster); else if (e.name.endsWith('.MOV')) out.push([e.name, readMov(Uint8Array.from(v.data(e)))]); } };
      walk(undefined);
      return out;
    };
    const asked = [], { avm, picture } = MvRec.prototype;
    for (const [round, what] of [['the first', 'AVM\'s answers'], ['the second', 'the frame at note 2']]) {
      const k = sent().length, encoded = mv.encoded, files = movies().length, flushes = s.cpu2.flushes.length, held = [];
      asked.length = 0;
      mv.avm = (w) => { asked.push(w[2]); if (round === 'the first' && !held.open) held.push(() => avm.call(mv, w)); else avm.call(mv, w); };
      let frames = 0;
      mv.picture = (posted) => { frames += 1; if (round === 'the second' && !held.open && frames === 2) held.push(() => picture.call(mv, posted)); else picture.call(mv, posted); };
      press(x, 'rec');
      ok(mv.main_state() === STATE.start && mv.movie_state() === (round === 'the first' ? STATE.prepared : STATE.runs) && mv.encoded === encoded && held.length > 0 && sent().slice(k).join() === '16 MVR_MAIN',
        `${round} REC, the control with ${what} held back (${held.length}): ${at()}`);
      ok(s.cpu2.flushes.slice(flushes).some(([from, task]) => from === h(FLUSH_RETURN) && task === '0x2003'), `${round} REC: MVR_MOVIE's cache flush: ${JSON.stringify(s.cpu2.flushes)}`);
      held.open = true;
      for (const go of held) go();
      idle(500);
      ok(mv.main_state() === STATE.rec && mv.movie_state() === STATE.runs && mv.encoded === encoded + 1, `${round} REC, let through: ${at()}`);
      if (round === 'the second') {                                                                    // the display changed: command 18
        for (const [id, what, ...v] of [['eye', 'the eye sensor', 1], ['lv', 'the LV key']]) {
          const n18 = sent().length;
          s.display_input(id, ...v); ca.pump(); idle(600);
          const words = sent().slice(n18);
          ok(words.length > 0 && words.every((q) => q === '18 MVR_MAIN') && mv.main_state() === STATE.rec && mv.movie_state() === STATE.runs, `${what} while it records: ${words}, ${at()}`);
        }
      }
      press(x, 'rec'); idle(1500);
      ok(mv.main_state() === STATE.movie && mv.movie_state() === 0 && mv.encoded === encoded + 2 && sent().slice(k).filter((q) => !/^18 /.test(q)).join() === '16 MVR_MAIN,26 MVR_MAIN,17 MVR_MAIN,23 MVR_MAIN', `${round} REC again: ${at()}`);
      ok(Object.values(AVM).every((c) => asked.filter((v) => v === c).length === 1), `${round} recording's requests to AVM: ${asked.map(h)}`);
      const now = movies(), mov = now.at(-1)?.[1], m = ca.movframes, want = (m.stopped - m.t0) / 1e9, got = mov?.tracks.filter((q) => q.type === 'vide').map((q) => q.samples.time / q.timescale)[0];
      ok(now.length === files + 1 && ca.movfiles === now.length && got <= want && want - got < 0.5 + 2 / m.fps, `${round} recording's file: ${now.map(([name]) => name)}, ${got} s of ${want}`);
    }
    delete mv.avm; delete mv.picture;
    ok(['S-MVRAVM', 'S-MVRTHUMB', 'S-MOVFILE'].every((n) => pl.stand_ins_in_use().includes(n)), `the recordings' stand-ins: ${pl.stand_ins_in_use()}`);
    [main, movie] = [mv.main, mv.movie];
  } catch (e) { bad.push(`--mvr native: ${e.message.slice(0, 800)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* ended by an error above */ }
  try {
    if (main === null || movie === null) throw new Error('no context to read: the session above did not get to REC');
    x = await open();
    const state = (a) => { const b = x.lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    turn(x, 'MOVIE'); press(x, 'rec');
    const answers = x.ca.take.requests.filter((q) => q.queue === 0x2001).map((q) => q.answer);
    ok(state(main) === 0 && state(movie) === 0 && answers.length > 1 && !answers.includes('native') && !x.pl.stand_ins_in_use().some((n) => /^[HS]-MVR/.test(n)),
      `the control, a default session: MVR_MAIN ${state(main)}, MVR_MOVIE ${state(movie)}, ${JSON.stringify(answers)}`);
    x.pl.close_session();
  } catch (e) { bad.push(`the default session: ${e.message.slice(0, 800)}`); checks++; }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = 0;
  const only = process.argv.slice(2);
  const { partNamed } = await import('./testrun.mjs');
  partNamed(only, ['--tasks', '--native']);
  for (const [name, f, arg] of [['the recorder\'s tasks', movrecStart, '--tasks'], ['--mvr native', movrecNative, '--native']]) {
    if (only.length && !only.includes(arg)) continue;
    const r = await f();
    console.log(`${name} on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
