// The movie recorder with the AV middleware's own tasks (--mvr avm; src/lab/mvrec.mjs, src/dev/venc.mjs S-VENC;
// docs/hle-gaps/4.3.md 4.3.115):
//   mvravmUnits    no firmware. The stand-in encoder's stream (src/dev/h264enc.mjs) read by src/dev/h264.mjs, each type of
//                  picture, and its emulation prevention; the unit's jobs of both halves as the driver sends them
//                  (E143's words, X): the picture, the stream's bytes, the list of its NAL units, both interrupts. The
//                  controls: a unit without the encoder refuses the same job, and each word that does not fit is refused
//   mvravmSession  in a session of the body (OM_EMU_MODEL): two recordings, of LONG ms and of about two seconds, at the
//                  dial's Movie. The firmware's encoder driver, its muxer and its file writer make each file: it is read back
//                  independently (refs/volume.mjs, refs/mov.mjs): the atoms, the three tracks' tables, every picture's
//                  type and order, the sound's length, one time code a picture; the recorder's name table names it. Then
//                  Play Movie plays the second one to its end, all its pictures and its sound with no underrun. No file
//                  of the lab's (S-MOVFILE) and no answer in AVM's place (S-MVRAVM) is in use.
//                  The control: a third recording whose frames are begun and posted, but not told to the movie module at
//                  their exposure, asks AVM for no sound at all: that call starts it
//                  The first recording is LONG ms: the frames sent keep up with the lab clock at each tick, however long
//                  a slice was, and the encoder has as many as the recording; the file has their whole groups
//                  with whole sound. No begin of a frame logs an error
//                  Refused by name: without CPU 1 native, without TAKE and CPU 2 native, or with the through image's own
//                  frames (S-THRSRC)
//   mvravmOther    in a session of the body: Play Movie of a 1920 x 1080 file of the lab's own (movFile) that was on the
//                  card, before any recording and after one of 3840 x 2160: the decoder's answers are its own with the
//                  encoder attached. Then the power lever during a recording: a clean power-off, and the file is there
//   node emu/test/test_mvravm.mjs [--units]
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { delimiter, escaped, greySlice, mainPps, mainSps } from '../src/dev/h264enc.mjs';
import { readPicture, readSliceData } from '../src/dev/h264.mjs';
import { JOB_NS, Venc } from '../src/dev/venc.mjs';
import { openVolume } from '../refs/volume.mjs';
import { PPS, codedPicture, spsOf } from '../src/lab/movfile.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const SIZE = [64, 48];
const annexB = (...units) => Uint8Array.from(units.flatMap((u) => [0, 0, 0, 1, ...u]));
export function mvravmUnits() {
  const t = tester(), { ok } = t, js = JSON.stringify;
  // the stream, by the decoder's reader: I, B, P, their numbers
  const held = { sps: new Map(), pps: new Map() }, KINDS = [[0, 0, 0], [2, -1, 1], [1, 2, 1], [2, 1, 2]];
  for (const [kind, n, frame_num] of KINDS) {
    const units = [delimiter(kind), ...(kind ? [] : [mainSps(SIZE), mainPps()]), greySlice(kind, SIZE, { frame_num, n })];
    const b = annexB(...units), pic = readPicture(b, held), out = readSliceData(b.subarray(pic.at), pic);
    ok(pic.slice.type === [2, 0, 1][kind] && pic.slice.frame_num === frame_num && out.ref === (kind !== 2) && pic.at + out.used === b.length,
      `a picture of the kind ${kind}: ${js(pic.slice)}, ${pic.at} + ${out.used} of ${b.length} bytes`);
    ok(kind ? out.planes === null : out.planes.every((p) => p.every((v) => v === 128)), `its planes: ${out.planes?.map((p) => p.length)}`);
  }
  ok(js([...escaped(Uint8Array.of(0, 0, 0, 0, 1, 0, 0, 4))]) === '[0,0,3,0,0,3,1,0,0,4]', 'the emulation prevention');
  // the unit: a picture's two jobs
  const OUT = 0xa56b0000, RESULT = 0xa5000000;
  const make = (encoder = true) => {
    const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), { vdec: u, bus, intc, clock } = m.devices, lines = [], rose = [];
    m.stderr = (l) => lines.push(l);
    const set = intc.setLine.bind(intc);
    intc.setLine = (irq, v) => { if (v) rose.push(irq); return set(irq, v); };
    if (encoder) u.encoder = new Venc(u);
    const wr = (o, v) => u.write(o, v >>> 0, 4, false), rd = (o) => u.read(o, 4, false);
    const main = (word, op, more = {}) => {
      for (const [o, v] of Object.entries({ 0x1c: 0, 0x80: 3, 0x28: RESULT, 0x3c: (SIZE[1] - 1) << 16 | SIZE[0] - 1, 0x4000: 0x89b0, 0x41b8: 0, 0x41bc: word, 0: 0, ...more })) wr(+o, v);
      wr(0, more[0] ?? 1); wr(0x4004, op);
    };
    const bacd = (op, more = {}) => {
      for (const [o, v] of Object.entries({ 0x1c: 0, 0xe0: 3, 0xb0: RESULT, 0xb8: OUT, 0xc4: OUT + 0xffff, 0x8000: 0x89b0, 0x200: 2, 0xa0: 1, ...more })) wr(+o, v);
      wr(0x8004, op);
    };
    const pass = () => clock.advance(clock.t + JOB_NS);
    return { u, bus, wr, rd, main, bacd, pass, rose, lines };
  };
  const refused = (f) => { try { f(); return false; } catch (e) { if (e !== BUS) throw e; return true; } };
  const x = make();
  x.wr(0x4000, 0x89b0); x.wr(0x4004, 0x3a00); x.pass();
  ok(x.u.encoder.jobs === 0 && x.rose.length === 0, 'the operation written back at the set-up, without the start, is no job');
  const want = [];
  for (const [word, op, kind, n, frame_num] of [[0, 0x100, 0, 0, 0], [0x10fe1001, 0x3a00, 2, -2, 1], [0x10031002, 0x2200, 1, 3, 1]]) {
    x.rose.length = 0;
    x.main(word & 0x00ffffff, op, { 0x41b8: frame_num << 16 }); x.pass();
    ok(x.rose.join() === '304' && x.rd(0x4024) === 1 && x.rd(0x84) === 1, `the main half's job ${op.toString(16)}: interrupts ${x.rose}`);
    x.wr(0x84, 1); x.bacd(op); x.pass();
    const units = [delimiter(kind), ...(kind ? [] : [mainSps(SIZE), mainPps()]), greySlice(kind, SIZE, { frame_num, n })], bytes = annexB(...units), got = new Uint8Array(bytes.length);
    x.bus.read(OUT, got); want.push(bytes.length);
    ok(x.rose.join() === '304,305' && x.rd(0x8024) === 1 && x.rd(0x85b8) === bytes.length && got.every((v, k) => v === bytes[k]), `the BACD half's job ${op.toString(16)}: ${x.rd(0x85b8)} bytes of ${bytes.length}`);
    ok(x.rd(0x204) === units.length && units.every((q, k) => x.rd(0x20c + 4 * k) === q.length), `its ${x.rd(0x204)} NAL units`);
    x.wr(0xe4, 1);
  }
  ok(js(x.u.encoder.status()) === js({ jobs: 3, pictures: 3, bytes: want.reduce((a, b) => a + b, 0), intra: 1, made: 0 }), `the encoder's count: ${js(x.u.encoder.status())}`);
  // the decoder's jobs with the encoder there: every word of both halves' answers is the decoder's, whatever the encoder
  // has stored at the same offset (+0x4108, +0x41bc, +0x8104 and +0x81b8). 64 x 40 of 48 coded rows, so the crop is not 0
  const AT = 0xa56b0020, head = annexB(spsOf([64, 40], 90000, 3600), PPS), slice = codedPicture([64, 40, Array.from({ length: 40 }, () => new Uint8Array(128).fill(128))]);
  const answers = (c) => {
    c.bus.write(AT, Uint8Array.from([...head, 0, 0, 0, 1, ...slice]));
    if (c.u.encoder) for (const [o, v] of [[0x4000, 0x89b0], [0x8000, 0x89b0], [0x4108, 0x00010002], [0x41bc, 0x00010002], [0x8104, 0x00010002], [0x81b8, 0x00010002]]) c.wr(o, v);
    const stored = c.u.encoder ? [0x4108, 0x41bc, 0x8104, 0x81b8].map(c.rd) : [];
    const run = (words) => { for (const [o, v] of words) c.wr(o, v); c.pass(); };
    run([[0x1c, 0], [0xe0, 3], [0xb0, AT], [0xc0, 0xffffffff], [0xc4, 0xffffffff], [0xa4, 3], [0xa0, 1], [0x8000, 0x8db0], [0x8008, 0x80000000], [0x800c, 0x1808], [0x8004, 0x100]]);
    run([[0x80, 3], [0x20, 0xffffffff], [0x24, 0xffffffff], [0x28, AT], [0x2c, 0xffffffff], [0x30, 0xffffffff], [0x38, 0x0fff0fff], [0x3c, 0xffff7fff], [4, 1], [0, 1], [0x4000, 0x8db0], [0x4008, 0x80000000], [0x400c, 0x1808], [0x4004, 0x100]]);
    return [stored, [0x4010, 0x4014, 0x4024, 0x4108, 0x41bc, 0x45b0, 0x45b4, 0x8010, 0x8014, 0x8024, 0x8104, 0x813c, 0x81b8].map(c.rd)];
  };
  const own = make(false), [, plain] = answers(own), [stored, beside] = answers(make());
  ok(plain[3] === 0x80040000 && plain[10] !== 0 && js(beside) === js(plain) && stored.every((q) => q === 0x00010002), `the decoder's answers with the encoder: ${beside.map((q) => q.toString(16))}, without it ${plain.map((q) => q.toString(16))}, stored ${stored}`);
  // the controls, each on a unit of its own
  ok(refused(() => { const c = make(false); c.main(0, 0x100); }), 'the control, a unit without the encoder: the job is refused');
  const no = [['a type that is not one', (c) => c.main(0x1003, 0x2200)], ['a B picture\'s word with a P picture\'s operation', (c) => c.main(0xfe1001, 0x2200)],
    ['an intra picture that starts no count', (c) => c.main(0x031000, 0x100)], ['interrupts off', (c) => c.main(0, 0x100, { 0x80: 0 })],
    ['a second job while one runs', (c) => { c.main(0, 0x100); c.wr(0x4004, 0x100); }], ['a BACD job without a picture', (c) => c.bacd(0x100)],
    ['a result read before the job\'s end', (c) => { c.main(0, 0x100); c.rd(0x4024); }],
    ['a BACD job of another input', (c) => { c.main(0, 0x100); c.pass(); c.bacd(0x100, { 0xb0: RESULT + 64 }); }],
    ['an access unit past the limit', (c) => { c.main(0, 0x100); c.pass(); c.bacd(0x100, { 0xc4: OUT + 20 }); }]];
  for (const [what, f] of no) ok(refused(() => f(make())), `the control, ${what}: not refused`);
  return { checks: t.checks, bad: t.bad };
}

const MOVIE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE', MENU = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', PLAYING = 'SS_PLAY_MOVIE_SLIDE/ID_ST_PLAY_MOVIE';
const LONG = 21000, FLAG_ERRORS = [0x43002003, 0x39010002];
const GROUP = 30, SOUND = 48000, PACKET = 0.04, INIT = [0x1001, 0x1002, 0x1003, 0x1004, 0x1008], VIDEO = 0x1005, AUDIO = 0x1006;
// the .MOV files on a card, [name, bytes], by the independent reader
function moviesOn(card) {
  const vol = openVolume((lba, len) => card.read(lba, len)), out = [];
  const walk = (dir) => { for (const e of vol.list(dir)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster); else if (e.name.endsWith('.MOV')) out.push([e.name, Uint8Array.from(vol.data(e))]); } };
  walk(undefined);
  return out;
}
export async function mvravmSession() {
  const t = tester(), { ok } = t, js = JSON.stringify;
  const { open } = await import('./test_movrec.mjs'), { formatCard } = await import('../host/card.mjs');
  const { readMov, readMain } = await import('../refs/mov.mjs');
  for (const [extra, want] of [[{ cpu1: 'stand-in', cpu2: 'native', take: 'native' }, /--mvr avm: needs CPU 1 native/], [{ cpu2: 'stand-in' }, /--mvr avm: needs TAKE and CPU 2 native/],
    [{ through_frames: true }, /--mvr avm with --lv-frames on: /]]) {
    let err = null;
    try { (await open({ mvr: 'avm', ...extra })).pl.close_session(); } catch (e) { err = e.message; }
    ok(want.test(err ?? ''), `the control, ${js(extra)}: ${err?.slice(0, 200) ?? 'opened'}`);
  }
  let x = null;
  try {
    const { card } = await formatCard();
    x = await open({ mvr: 'avm' }, card);
    const { pl, s, ca, lab, idle, key } = x, mv = s.cpu2.mvrec, enc = mv.encoder, v = lab.sim.m.devices.vdec;
    const wait = (f, ms) => { for (let k = 0; k < ms && !f(); k += 100) idle(100); return !!f(); };
    const press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(200); };
    const files = () => moviesOn(card);
    const still = mv.standby, names = s.status().mode_dial_positions.map((p) => p.name);
    if (MODEL === 'E147') s.switch_input('still_movie', 1); else s.switch_input('mode_dial', names.indexOf('MOVIE'));
    ca.pump();
    ok(wait(() => mv.main_state() === still, 5000), `the dial's Movie: ${js(mv.status())}`);
    idle(1000);
    // one recording of `ms`: what it asked AVM for
    const record = (ms) => {
      const before = new Map(mv.asked), end = () => mv.main_state() === still && mv.movie_state() === 0;
      press('rec');
      const on = wait(() => mv.main_state() === still + 2, 5000);
      // (a slice at a time: after its tick no frame due at the slice's start is missing)
      let late = 0;
      for (const to = lab.lab_time() + ms * 1e6; lab.lab_time() < to;) {
        const m = ca.movframes, due = Math.floor((lab.lab_time() - m.t0) / 1e9 * m.fps);
        s.idle_slice(Math.min(to, lab.lab_time() + 50e6));
        if (mv.sent) late = Math.max(late, due - mv.sent);
      }
      press('rec');
      const over = wait(end, 8000);
      idle(500);
      return { on, over, late, m: ca.movframes, asked: Object.fromEntries([...mv.asked].map(([c, n]) => [c, n - (before.get(c) ?? 0)])) };
    };
    for (const round of [1, 2]) {
      const pictures = enc.pictures, r = record(round === 1 ? LONG : 1500), all = files(), [name, bytes] = all.at(-1) ?? [], tag = `${MODEL}, recording ${round}`;
      ok(r.on && r.over && INIT.every((c) => r.asked[c] === 1) && r.asked[VIDEO] > 30 && r.asked[AUDIO] > 30, `${tag}: ${js(r)}, ${js(mv.status())}`);
      ok(all.length === round && name === `P101000${round}.MOV`, `${tag}: the files ${all.map(([n]) => n)}`);
      ok(r.late <= 0, `${tag}: ${r.late} frames behind after a tick`);
      if (!bytes) continue;
      const m = readMov(bytes), [film, sound, code] = ['vide', 'soun', 'tmcd'].map((k) => m.tracks.find((q) => q.type === k)), n = film.samples.count, a = readMain(bytes, film);
      ok(m.top.join() === 'ftyp,moov,free,mdat' && m.tracks.length === 3 && film.format === 'avc1' && js(a.sps.size) === '[3840,2160]' && film.entry.width === 3840 && film.entry.height === 2160, `${tag}: ${m.top}, ${m.tracks.map((q) => q.type)}, ${js(a.sps)}`);
      // the encoder's own pictures, in whole groups: an intra picture, then two B pictures ahead of each P picture. The
      // file has a group only with all its sound (I), which comes in packets of PACKET s (X: 51 packets, 120 pictures at
      // 59.94 of 123 encoded; 50, which are 2.000 s of 2.002, 90 of 123). MVR_ENC fills the last group behind the stop in
      // less time than its pictures last, so a stop at some moments leaves it short of a packet, and it is not in the file
      const g = r.m.fps > 40 ? GROUP : GROUP / 2, coded = enc.pictures - pictures, whole = g * Math.min(Math.floor(coded / g), Math.floor(r.asked[AUDIO] * PACKET * r.m.fps / g));
      ok(n === whole, `${tag}: ${n} pictures of ${coded} encoded, with ${r.asked[AUDIO]} packets of sound: ${whole}`);
      const shown = a.pictures.map((p, i) => [p, i]), group = (film.samples.sync[1] ?? n + 1) - 1;
      ok(film.samples.sync.every((q, k) => q === 1 + k * group) && shown.every(([p, i]) => p.type === (i % group === 0 ? 'I' : i % 3 === 0 ? 'P' : 'B')), `${tag}: the types ${a.pictures.slice(0, group + 1).map((p) => p.type).join('')}, sync samples ${film.samples.sync}`);
      const order = [0, -2, -1, 3, 1, 2, 6, 4, 5].map((q) => 2 * q);
      ok(film.samples.sync.every((q) => js(a.pictures.slice(q - 1, q + 8).map((p) => p.order)) === js(order)), `${tag}: the order ${a.pictures.slice(0, 9).map((p) => p.order)}`);
      const length = film.samples.time / film.timescale, meant = (r.m.stopped - r.m.t0) / 1e9;
      ok(Math.abs(n / length - r.m.fps) < 0.01 && coded / r.m.fps - meant > -0.1 && length - meant < 0.55 && Math.abs(sound.samples.count / SOUND - length) < 0.1 && sound.entry.rate === SOUND && sound.entry.channels === 2 && code.samples.count === n,
        `${tag}: ${length} s of ${meant}, ${n / length} a second of ${r.m.fps}, ${coded} encoded, sound ${sound.samples.count / SOUND} s, ${code.samples.count} time codes`);
      ok(film.samples.chunks.length === sound.samples.chunks.length && film.samples.chunks.every(([o], i) => o < sound.samples.chunks[i][0] && o > code.samples.chunks[i][0]), `${tag}: the chunks ${js([film, sound, code].map((q) => q.samples.chunks.map(([o]) => o)))}`);
    }
    const used = pl.stand_ins_in_use();
    ok(['S-VENC', 'A-VENCDONE', 'A-VENCTIME', 'A-VENCPIC', 'A-VENCSTAT', 'S-MVRIMG'].every((k) => used.includes(k)) && !used.includes('S-MOVFILE') && !used.includes('S-MVRAVM') && !s.cpu1.problem() && !s.cpu2.problem(), `the stand-ins in use: ${used}`);
    // Play Movie of the second one, the newest
    key('play', 'down'); ca.pump(); idle(100); key('play', 'up');
    const gui = () => s.status().gui_name;
    ok(wait(() => gui() === MOVIE, 6000), `PLAY: ${gui()}`);
    idle(600);
    const film = readMov(files()[1][1]).tracks.find((q) => q.type === 'vide').samples, port = () => s.audio_hw.status().port, had = port().slots, seen = [];
    press('ok');
    ok(wait(() => gui() === MENU, 4000), `OK: ${gui()}`);
    idle(600); press('ok');
    wait(() => { const g = gui(); if (g !== seen.at(-1)) seen.push(g); return seen.includes(PLAYING) && g === MOVIE; }, 3000 + 1000 * film.time / 180000 + 3000);
    const p = port();
    ok(seen.includes(PLAYING) && seen.at(-1) === MOVIE && v.pictures === film.count && !v.refused, `Play Movie: ${seen}, ${v.pictures} pictures of ${film.count}, ${js(v.refused)}`);
    ok(p.underruns === 0 && p.overruns === 0 && p.slots - had > 100, `its sound: ${p.slots - had} slots, ${p.underruns} underruns, ${p.overruns} overruns`);
    // the control: at Movie again, frames that are begun and posted alone. No sound, and the muxer's file has no sample
    key('s1', 'down'); idle(300); key('s1', 'up');
    ok(wait(() => mv.main_state() === still, 5000), `back at Movie: ${js(mv.status())}`);
    idle(1000);
    mv.expose = () => {};
    const quiet = record(1500);
    delete mv.expose;
    ok(quiet.on && !quiet.asked[AUDIO] && quiet.asked[VIDEO] > 30, `the control, frames without their exposure: ${js(quiet)}`);
    const empty = readMov(files().at(-1)[1]);
    const errors = lab.kernel.errors.map((e) => e[0] >>> 0).filter((c) => FLAG_ERRORS.includes(c));
    ok(errors.length === 0, `the begins of the frames logged ${errors.length} errors`);
    ok(files().length === 3 && empty.tracks.every((q) => q.samples.count === 0), `its file: ${js(empty.tracks.map((q) => q.samples.count))}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  try { x?.pl.close_session(); } catch { /* ended by an error above */ }
  return { checks: t.checks, bad: t.bad };
}

export async function mvravmOther() {
  const t = tester(), { ok } = t, js = JSON.stringify, { openCard, movieOf } = await import('./test_playmovie.mjs'), { readMov } = await import('../refs/mov.mjs'), COUNT = 25;
  let x = null;
  try {
    x = await openCard([movieOf([1920, 1080], COUNT)], { mvr: 'avm' });
    const { pl, s, lab, ca, idle, press, card } = x, mv = s.cpu2.mvrec, v = lab.sim.m.devices.vdec, gui = () => s.status().gui_name;
    const wait = (f, ms) => { for (let k = 0; k < ms && !f(); k += 100) idle(100); return !!f(); };
    const play = (what) => {
      const had = v.pictures, seen = [], menu = press('ok', MENU);
      s.key('ok', 'down'); ca.pump(); idle(100); s.key('ok', 'up'); ca.pump();
      wait(() => { const g = gui(); if (g !== seen.at(-1)) seen.push(g); return seen.includes(PLAYING) && g === MOVIE; }, 7000);
      ok(menu === MENU && seen.includes(PLAYING) && seen.at(-1) === MOVIE && v.pictures - had === COUNT && !v.refused, `${MODEL}, Play Movie of a 1920 x 1080 file ${what}: ${menu}, ${seen}, ${v.pictures - had} pictures of ${COUNT}, ${js(v.refused)}`);
    };
    ok(press('play', MOVIE) === MOVIE && mv.encoder.jobs === 0, `PLAY: ${gui()}`);
    play('before any recording');
    const record = () => {
      s.key('s1', 'down'); ca.pump(); idle(300); s.key('s1', 'up'); ca.pump();
      if (MODEL === 'E147') s.switch_input('still_movie', 1); else s.switch_input('mode_dial', s.status().mode_dial_positions.map((p) => p.name).indexOf('MOVIE'));
      ca.pump();
      ok(wait(() => mv.main_state() === mv.standby, 5000), `the dial's Movie: ${js(mv.status())}`);
      idle(1000); press('rec', '');
      ok(wait(() => mv.main_state() === mv.standby + 2, 5000), `REC: ${js(mv.status())}`);
    };
    record();
    press('rec', '');
    ok(wait(() => mv.main_state() === mv.standby && mv.movie_state() === 0, 8000) && mv.encoder.pictures > 0, `REC again: ${js(mv.status())}`);
    idle(1000);
    ok(press('play', MOVIE) === MOVIE && press('left', MOVIE) === MOVIE, `PLAY and LEFT: ${gui()}`);
    play('after a recording of 3840 x 2160');
    // the power lever two seconds into a recording. (Not in the session above: its control leaves the audio driver's count
    // of open sounds at -1, as the recorder ends one that never began, and the driver logs 0x06105005 for it at the end, X)
    record();
    idle(2000);
    let off = 'off';
    try { pl.power('off'); } catch (e) { off = e.message.slice(0, 400); }
    const all = moviesOn(card), n = readMov(all.at(-1)[1]).tracks.find((q) => q.type === 'vide').samples.count, errors = lab.kernel.errors.filter((e) => FLAG_ERRORS.includes(e[0] >>> 0)).length;
    ok(off === 'off' && all.map(([q]) => q).join() === 'P1010001.MOV,P1010002.MOV,P1010003.MOV' && n > 1.5 * ca.movframes.fps && errors === 0, `the power lever during a recording: ${off}, ${all.map(([q]) => q)}, ${n} pictures, ${errors} errors of the begins`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  try { x?.pl.close_session(); } catch { /* ended by an error above */ }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = [['units', mvravmUnits()]];
  if (!process.argv.includes('--units')) rows.push([`--mvr avm on ${MODEL}`, await mvravmSession()], ['a file of another size', await mvravmOther()]);
  for (const [name, r] of rows) { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((v) => console.log('  ', v)); }
  process.exit(rows.some(([, r]) => r.bad.length) ? 1 : 0);
}
