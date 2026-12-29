// The recorder's other movie modes with --mvr native and --mvr avm (src/lab/mvrec.mjs, src/dev/venc.mjs,
// src/fw/facts-moviemode.mjs; docs/hle-gaps/4.8.md 4.8.62):
//   moviemodesUnits    no firmware. A movie frame's code by the settings (frame_code_of), with tables of the form of the
//                      firmware's; the frames the recorder adds after a stop (run_on, this file's own); the stand-in encoder
//                      refuses H.265 by name in both halves, and codes at an intra picture the planes the image pipeline's
//                      model made, read back here; the control: planes it did not make are not read, the picture is grey.
//                      The recordings refused at their first frame, and that the texts a session shows say the same
//   moviemodesRules    the tables and the offsets the rules read on this body (OM_EMU_MODEL; E143, E146, E147), and none
//                      on a body without them. The controls: a second place and a changed test are refused
//   moviemodesNative   --mvr native with the through image's own frames: high speed movies of 120 a second in H.264 and in
//                      H.265 end in the movie's standby; for each picture mode (off, HLG, SUPERFLAT, OM-Log and E147's two
//                      others) and codec, what AVM's init says of the colours, and what MVR's functions give DISPLAY for
//                      the view assist, off and on. The control: with the clip's thumbnail made by the firmware
//                      (no-clipthumb) the same stop ends in a fault
//   moviemodesAvm      --mvr avm: the files the firmware writes for 120 a second at 60, 240 at 24 and 100 at 25 are read
//                      back (refs/volume.mjs, refs/mov.mjs), Play Movie plays the first of them to its end; before them
//                      E147's S&Q at 15 and 60 frames a second; an OM-Log movie; H.265 is refused by name at REC.
//                      REC at eight places in the lab's slices records each time; the control (early-recbyte) loses one.
//                      E147's second S&Q recording does not start without a standby frame between (no-standbyframe)
//   moviemodesLapse    --mvr avm: Interval Shooting with its time-lapse movie. The application, the play manager and the
//                      movie editor make the file by themselves at the pictures' end: 5, 10, 15 and 30 pictures a second
//                      (each one 6, 3, 2 and 1 times), 720P, 1080P and 4K, 29.97 frames a second, whole groups of 15, the
//                      sound silent and as long, no file of the lab's; the first intra picture is the first picture in the
//                      middle of black sides; Play Movie plays it. The control: with 12 pictures a second (no value of the
//                      menu) the movie editor refuses it and no file comes
//   moviemodesLapseDefault  the same in a session without --mvr, as the player starts it: the firmware's movie, a
//                      recording after it (the lab's file), and Play Movie of the first. The control: without the encoder's
//                      stand-in the session stops at the unit's register
//   node emu/test/test_moviemodes.mjs [--units | --native | --avm | --lapse]
import { fileURLToPath } from 'node:url';
import { A, MODEL } from '../src/fw/model.mjs';
import { createMachine } from '../src/machine.mjs';
import { BUS } from '../src/core/mem.mjs';
import { JOB_NS, Venc } from '../src/dev/venc.mjs';
import { readPicture, readSliceData } from '../src/dev/h264.mjs';
import { mixedFrame } from './test_h264.mjs';
import { planesOf } from '../src/lab/h264enc.mjs';
import { MvRec, frame_code_of } from '../src/lab/mvrec.mjs';
import { CAMAPP_STAND_INS } from '../src/lab/camapp.mjs';
import { STAND_INS } from '../src/lab/playui.mjs';
import { frameCodec, frameCodes } from '../src/fw/facts-moviemode.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readMov } from '../refs/mov.mjs';
import { readFileSync, readdirSync } from 'node:fs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const js = JSON.stringify;
// the firmware's tables, [code, rate] a row (D; the first row, the magnified frame's, is another code on a body)
const PLAIN = [[2, 0], [8, 0], [9, 0]], HQ = [[3, 0], [10, 0], [11, 0]], RAW = [[2, 0], [10, 0], [11, 0]];
const HIGH = [[4, 60], [4, 0]], HIGH_HQ = [[6, 60], [6, 0]], ROWS = { 3: 1, 5: 1, 6: 1, 8: 2, 9: 3 };
const LOGS = MODEL === 'E147' ? [255, 252, 251] : [255];
// The frames MVR_MOVIE sends the encoder after a stop: n sent so far, `gop` the group's length (0x50449fe1, D)
export const run_on = (n, gop) => (n > gop + 2 ? gop + 3 - n % gop : 2 * gop + 3 - n);

export function moviemodesUnits() {
  const t = tester(), { ok } = t;
  const tables = (logs) => ({ logs, rows: ROWS, plain: [[33, 0], ...PLAIN], hq: [[34, 0], ...HQ], raw: [[33, 0], ...RAW], high: HIGH, high_hq: HIGH_HQ });
  const C = tables([255]), D = tables([255, 252, 251]), code = (S, T = C) => js(frame_code_of(T, { mode: 1, size: 6, rate: 30, ...S }));
  const is = (c, r) => js({ code: c, rate: r });
  for (const [size, plain, hq] of [[6, 2, 3], [8, 8, 10], [9, 9, 11]]) {
    ok(code({ size }) === is(plain, 30) && code({ size, codec: 1 }) === is(hq, 30), `size ${size}: ${code({ size })}, H.265 ${code({ size, codec: 1 })}`);
    ok(code({ size, picture: 255 }) === is(hq, 30) && code({ size, picture: 254 }) === is(plain, 30) && code({ size, picture: 253 }) === is(plain, 30), `size ${size}: OM-Log ${code({ size, picture: 255 })}`);
    ok([252, 251].every((picture) => code({ size, picture }) === is(plain, 30) && code({ size, picture }, D) === is(hq, 30)), `size ${size}: the picture modes 252 and 251 of E147`);
  }
  ok(code({ size: 8, codec: 1, raw: true }) === is(10, 30) && code({ codec: 1, raw: true }) === is(2, 30), 'RAW over HDMI');
  ok(code({ mode: 8, rate: 120 }) === is(4, 60) && code({ mode: 8, rate: 120, recording: true }) === is(4, 120) && code({ mode: 8, rate: 120, recording: true, codec: 1 }) === is(6, 120),
    `high speed: ${code({ mode: 8, rate: 120 })} in standby, ${code({ mode: 8, rate: 120, recording: true })}`);
  ok(code({ mode: 8, size: 8, rate: 120 }) === 'null' && code({ size: 7 }) === 'null', 'the controls: high speed at 4K, and a size of no row, have no code');
  ok(run_on(183, 30) === 30 && run_on(39, 30) === 24 && run_on(20, 30) === 43, `the run-on: ${[183, 39, 20].map((n) => run_on(n, 30))}`);
  // what is refused at a recording's first frame, and the text of it (A-THRSRC-3)
  const refusal = (films, f) => { try { MvRec.prototype.recordable.call({ films, standby: 16, main_state: () => 18 }, { mode: 1, size: 6, codec: 0, ...f }); return null; } catch (e) { return e.message; } };
  const refused = [[{ size: 3 }, 1, 1], [{ codec: 1 }, 0, 1], [{ mode: 8, fps: 120 }, 0, 0], [{}, 0, 0]];
  ok(refused.every(([f, native, avm]) => !!refusal(false, f) === !!native && !!refusal(true, f) === !!avm), `refused: ${js(refused.map(([f]) => [f, refusal(false, f), refusal(true, f)]))}`);
  ok(/A recording at the size code 3 is refused at its first frame, and with --mvr avm one in H\.265 too/.test(CAMAPP_STAND_INS['A-THRSRC-3']) && !/above \d+ frames a second is refused/.test(CAMAPP_STAND_INS['A-THRSRC-3']), 'A-THRSRC-3 says what is refused');
  // the frame begun at a recording's first own command 23, once (H-MVRFRAME), and the text of it
  const begun = [], r = { queues: { commands: 1 }, s: { opts: {} }, over: false, declined: false, takes_command: () => true, picture: (posted) => begun.push(posted) };
  for (const command of [16, 26, 17, 23, 23]) MvRec.prototype.takes.call(r, 1, command);
  ok(js(begun) === '[false]' && /one is begun and not posted at TAKE's command 23/.test(STAND_INS['H-MVRFRAME']), `the standby's frame after a recording: ${js(begun)}`);
  // the encoder: the operation group in both halves' control words
  const m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), u = m.devices.vdec, lines = [];
  m.stderr = (l) => lines.push(l);
  u.encoder = new Venc(u);
  for (const base of [0x4000, 0x8000]) {
    let hit = false;
    lines.length = 0;
    u.write(base, 0x8ab0, 4, false);
    try { u.write(base + 4, 0x100, 4, false); } catch (e) { if (e !== BUS) throw e; hit = true; }
    ok(hit && lines.some((l) => /H\.265 \(the operation group 10\) is not modelled/.test(l)), `H.265 in the half ${base.toString(16)}: ${hit}, ${lines}`);
  }
  // an intra picture's job over planes in memory: 192 x 120 in rows of 256, 8 of its 128 coded rows its last one again
  const [w, h, pitch, Y, C2, RESULT, OUT] = [192, 120, 256, 0xa5400000, 0xa5420000, 0xa5440000, 0xa5480000], { bus, clock } = u;
  const [py, pc] = planesOf(mixedFrame(w, h)), pipe = { pictures_made: new Map() }, e = new Venc(u, pipe);
  for (let j = 0; j < h; j++) bus.write(Y + j * pitch, py, j * w, w);
  for (let j = 0; j < h / 2; j++) bus.write(C2 + j * pitch, pc, j * w, w);
  u.encoder = e;
  const wr = (o, v) => u.write(o, v >>> 0, 4, false), off = (a, b) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
  const intra = () => {
    for (const [o, v] of [[0x1c, 0], [0x80, 3], [0x20, Y], [0x24, C2], [0x28, RESULT], [0x3c, (h - 1) << 16 | (w - 1)], [0x41b8, 0], [0x41bc, 0x1000], [0x4000, 0x89b0], [0, 1], [0x4004, 0x100]]) wr(o, v);
    clock.advance(clock.t + JOB_NS); wr(0x84, 1);
    for (const [o, v] of [[0xe0, 3], [0xb0, RESULT], [0xb8, OUT], [0xc4, OUT + 0x3ffff], [0x8000, 0x89b0], [0x200, 2], [0xa0, 1], [0x8004, 0x100]]) wr(o, v);
    clock.advance(clock.t + JOB_NS); wr(0xe4, 1);
    const b = new Uint8Array(u.read(0x85b8, 4, false)); bus.read(OUT, b);
    const pic = readPicture(b, { sps: new Map(), pps: new Map() });
    return readSliceData(b.subarray(pic.at), pic).planes;
  };
  const grey = intra();
  pipe.pictures_made.set(Y, { c: C2, pitch });
  const made = intra();
  ok(made && off(made[0], py) < 3 && off(made[1], pc) < 3 && e.made === 1 && e.pictures === 2, `an intra picture of made planes: ${made && [off(made[0], py), off(made[1], pc)]} from them, ${js(e.status())}`);
  ok(grey && grey.every((p) => p.every((v) => v === 128)), 'the control, planes nothing made: grey');
  return { checks: t.checks, bad: t.bad };
}

const imageOf = (model) => {
  const dir = new URL(`../../unpacked/${model}/`, import.meta.url), name = readdirSync(dir).find((f) => /\.blk00000000\.OE\.0100\.bin$/.test(f));
  return new Uint8Array(readFileSync(new URL(name, dir)));
};
export function moviemodesRules() {
  const t = tester(), { ok } = t, img = imageOf(MODEL), C = frameCodes(img), E147 = MODEL === 'E147';
  ok(C.raw_at === (E147 ? 50 : 48) && js(C.logs) === js(LOGS) && js(C.rows) === js(ROWS), `${MODEL}: ${C.raw_at}, ${C.logs}, ${js(C.rows)}`);
  ok([[C.plain, PLAIN], [C.hq, HQ], [C.raw, RAW]].every(([got, want]) => js(got.slice(1)) === js(want)) && js(C.high) === js(HIGH) && js(C.high_hq) === js(HIGH_HQ), `${MODEL}, the tables: ${js(C)}`);
  ok(frameCodec(img) === (MODEL === 'E143' ? 700 : 712), `${MODEL}, the codec's place: ${frameCodec(img)}`);
  const none = img.slice(), at = C.at - 0x50000000, message = (f) => { try { return `got ${js(f())}`; } catch (e) { return e.message; } };
  none.fill(0, at, at + 4);
  ok(frameCodes(none) === null, 'the control, the function\'s first bytes gone: none');
  const two = img.slice();
  two.set(img.subarray(at, at + 0x100), at + 0x400);
  ok(/^frameCodes: 2 places/.test(message(() => frameCodes(two))), `the control, two of them: ${message(() => frameCodes(two))}`);
  // the first size test's number
  const other = img.slice(), size = other.findIndex((v, i) => i > at && v === 0xaa && other[i + 1] === 3 && other[i + 2] === 0xc8);
  other[size + 1] = 4;
  ok(/^frameCodes: the function at .*the sizes 4,5,6,8,9/.test(message(() => frameCodes(other))), `the control, another size: ${message(() => frameCodes(other))}`);
  return { checks: t.checks, bad: t.bad };
}

const STATE = MODEL === 'E143' ? { movie: 16, rec: 18 } : { movie: 6, rec: 8 };
const READ = A(0x500417DA), WRITE = A(0x5004188B), VIDEO = 0x1005, AUDIO = 0x1006, ONCE = [0x1001, 0x1002, 0x1003, 0x1004, 0x1008];
const S = { mode: 0xF021, size: 0xF031, rate: 0xF061, speed: 0xF072, recorded: 0x6C22, codec: 0x6C31, picture_on: 0x9361, picture: 0x1D41, assist: 0x1D51 }, HIGH_MODE = 8;
// 0x39003801: once a high speed recording (X); 0x39000111: E146's with the through image's own frames in any recording, a
// frame whose record says at +10 that no new one came (0x504298b1, D)
const KNOWN = [0x39003801, ...(MODEL === 'E146' ? [0x39000111] : [])];
async function start(options, card = null) {
  const { open } = await import('./test_movrec.mjs'), { formatCard } = await import('../host/card.mjs');
  card ??= (await formatCard()).card;
  const x = await open(options, card), { s, lab, ca, key } = x, mv = s.cpu2.mvrec, sim = lab.sim, packets = [];
  const wait = (f, ms) => { for (let k = 0; k < ms && !f(); k += 100) x.idle(100); return !!f(); };
  const set = (id, element, v) => { lab.call(WRITE, { d0: id, d1: element, a0: 0, a1: v }, null, null, 2000000); s.settle('test: a setting'); };
  const read = (id, element = 0) => { const v = lab.call(READ, { d0: id, d1: element, a0: 0 }, null, null, 2000000).d0 & 0xFFFF; s.settle('test: a setting'); return v; };
  const press = (k) => { key(k, 'down'); x.idle(100); key(k, 'up'); x.idle(200); };
  // AVM's init, its 36 bytes (0x50450bf4, D), and how many of each request: `asked` is the native session's own count
  const asked = new Map();
  const look = (w) => {
    asked.set(w[2], (asked.get(w[2]) ?? 0) + 1);
    if (w[2] !== 0x1001) return;
    const b = Uint8Array.from(sim.read(w[3], 36)), v = new DataView(b.buffer);
    packets.push({ kind: b[1], sound: [v.getUint32(4, true), b[29]], fps: v.getUint16(8, true), play: v.getUint16(10, true), speed: v.getUint16(12, true), limited: v.getUint32(16, true) > 0, size: b[22], colours: [b[23], b[24], b[30]], timecode: b[28] });
  };
  for (const name of ['request', 'avm']) { const f = mv[name].bind(mv); mv[name] = (w) => { look(w); return f(w); }; }
  x.idle(500);
  if (MODEL === 'E147') s.switch_input('still_movie', 1); else s.switch_input('mode_dial', s.status().mode_dial_positions.map((p) => p.name).indexOf('MOVIE'));
  ca.pump();
  if (!wait(() => mv.main_state() === STATE.movie, 5000)) throw new Error(`the dial's Movie: ${js(mv.status())}`);
  x.idle(500);
  const high = (recorded, play) => {
    set(S.recorded, HIGH_MODE, recorded); set(S.rate, HIGH_MODE, play); set(S.speed, HIGH_MODE, Math.round(play * 100 / recorded)); set(S.mode, 0, HIGH_MODE);
    ca.pump(); x.idle(1000);
  };
  const record = (ms) => {
    const before = new Map(asked), logged = lab.kernel.errors.length, thumbs = mv.thumbs, shrunk = mv.shrunk;
    let sent = 0;
    press('rec');
    const on = wait(() => mv.main_state() === STATE.rec, 5000);
    x.idle(ms);
    press('rec');
    const over = wait(() => mv.main_state() === STATE.movie && mv.movie_state() === 0, 8000);
    x.idle(500);
    const of = Object.fromEntries([...asked].map(([c, n]) => [c, n - (before.get(c) ?? 0)]).filter(([, n]) => n));
    sent = mv.log.filter(([, what]) => what === 'a recorded frame to MVR_MOVIE').length;
    return { on, over, asked: of, sent, thumbs: mv.thumbs - thumbs, shrunk: mv.shrunk - shrunk, errors: lab.kernel.errors.slice(logged).map((e) => e[0] >>> 0).filter((c) => c >>> 24 === 0x39 && !KNOWN.includes(c)).map((c) => c.toString(16)), packet: packets.at(-1), ended: mv.status() };
  };
  return { ...x, card, mv, wait, set, read, press, high, record };
}
// a whole recording: each of AVM's requests once, and no error of the recorder's
const once = (r) => ONCE.every((c) => r.asked[c] === 1) && !r.errors.length;
const moviesOn = (card) => {
  const vol = openVolume((lba, len) => card.read(lba, len)), out = [];
  const walk = (dir) => { for (const e of vol.list(dir)) if (e.name !== '.' && e.name !== '..') { if (e.dir) walk(e.cluster); else if (e.name.endsWith('.MOV')) out.push([e.name, Uint8Array.from(vol.data(e))]); } };
  walk(undefined);
  return out;
};
const ended = (x) => { try { x?.pl.close_session(); } catch { /* ended by an error above */ } };

// the picture modes: [name, the setting's value, null for off, the picture kind, prm_pic_mode] (0x50449476, 0x50454161, D)
const PICTURES = [['off', null, 0, 1], ['SUPERFLAT', 254, 1, 2], ['OM-Log', 255, 2, 3], ['HLG', 253, 3, 4], ...(MODEL === 'E147' ? [['252', 252, 4, 1], ['251', 251, 5, 1]] : [])];
// the init's +23, +24 and +30 (0x50444001, 0x50451608, 0x5045162c, D): ITU-T H.273's numbers by the codec and the kind
const COLOURS = (codec, kind) => (codec ? [kind === 2 || kind === 3 ? 9 : 1, kind === 3 ? 18 : 14, 1] : [kind === 3 ? 9 : 1, 1, 0]);
export async function moviemodesNative() {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await start({ mvr: 'native', through_frames: true });
    const { mv, high, record, set, lab } = x;
    high(120, 60);
    for (const codec of [0, 1]) {
      set(S.codec, 0, codec); x.idle(300);
      const standby = mv.form(), r = record(700), tag = `${MODEL}, 120 a second in ${codec ? 'H.265' : 'H.264'}`;
      ok(standby.code === (codec ? 6 : 4) && standby.rate === 60, `${tag}, the standby's frames: ${js(standby)}`);
      ok(r.on && r.over && once(r) && r.asked[VIDEO] > 60 && !r.asked[AUDIO] && r.shrunk === 1 && r.thumbs === 3, `${tag}: ${js(r)}`);
      ok(js(r.packet) === js({ kind: 2, sound: [48000, 16], fps: 120, play: 60, speed: 100, limited: false, size: 1, colours: COLOURS(codec, 0), timecode: 0 }), `${tag}, AVM's init: ${js(r.packet)}`);
    }
    set(S.mode, 0, 1); x.ca.pump(); x.idle(1000);
    for (const [name, value, kind, prm] of PICTURES) {
      set(S.picture_on, 0, value === null ? 0 : 1);
      if (value !== null) set(S.picture, 0, value);
      for (const codec of [0, 1]) {
        set(S.codec, 0, codec); x.idle(200);
        const tag = `${MODEL}, ${name} in ${codec ? 'H.265' : 'H.264'}`, f = mv.form(), hq = codec || LOGS.includes(value), r = record(300);
        ok(f.code === { 6: hq ? 3 : 2, 8: hq ? 10 : 8, 9: hq ? 11 : 9 }[f.size], `${tag}, the frame's code: ${js(f)}`);
        ok(r.on && r.over && once(r) && r.shrunk === 0 && r.packet.kind === 1 && js(r.packet.colours) === js(COLOURS(codec, kind)), `${tag}: ${js(r)}`);
      }
      for (const [on, mask, word, raw, lut] of [[0, 1, 7, 0, 0], [1, 1, 7, 0, 1], [1, 4, 7, 0, 1], [1, 4, 7, 1, 0], [1, 4, 1, 0, 0]]) {
        set(S.assist, 0, on);
        const v = mv.view_assist(mask, word, raw), want = { kind, lut_onoff: kind === 1 || kind === 2 ? lut : 0, prm_pic_mode: prm };
        ok(js(v) === js(want), `${MODEL}, ${name}, the view assist ${on} for the output ${mask} of ${word}, RAW ${raw}: ${js(v)}, not ${js(want)}`);
      }
      set(S.assist, 0, 0);
    }
    ok(!x.s.cpu2.problem() && x.pl.stand_ins_in_use().includes('S-MVRTHUMB'), `${MODEL}, CPU 2: ${x.s.cpu2.problem()}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  ended(x);
  let err = null;
  try {
    x = await start({ mvr: 'native', through_frames: true, x_mutant: 'no-clipthumb' });
    x.high(120, 60);
    const r = x.record(700);
    err = `${js(r)}, ${x.s.cpu2.problem()}`;
  } catch (e) { err = e.message; }
  // (the library's pipeline block, E143's 0x50481bc8)
  ok(/fault|unmapped|bus/i.test(err), `${MODEL}, the control, the clip's thumbnail made: ${err?.slice(0, 500)}`);
  ended(x);
  return { checks: t.checks, bad: t.bad };
}

// E147's S&Q: the set `mode` chosen (the application's setter of 2237) and the switch at S&Q
function sq({ s, ca, lab, idle }, mode, ms) {
  const turn = (id, v, n) => { s.switch_input(id, v); ca.pump(); idle(n); };
  turn('creative_dial', 2, ms); turn('still_movie', 1, 1000);
  lab.call(0x503F835F, { d0: 2237, d1: mode }, null, null, 5e7); s.settle('test: the S&Q set');
  turn('still_movie', 0, 1500);
}
const MOVIE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE_MOVIE', MENU = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', PLAYING = 'SS_PLAY_MOVIE_SLIDE/ID_ST_PLAY_MOVIE';
export async function moviemodesAvm() {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await start({ mvr: 'avm' });
    const { mv, high, record, set, s, lab, ca, idle, wait, press, card } = x;
    const film = () => { const [name, bytes] = moviesOn(card).at(-1) ?? []; return bytes && { name, m: readMov(bytes), of(k) { return this.m.tracks.find((q) => q.type === k); } }; };
    let files = 0, plays = 0;
    // E147's slow and quick motion at the switch's S&Q (docs 4.8.62): with sound of silence, 0x1006, and a time code
    if (MODEL === 'E147') {
      let k = 0;
      for (const [mode, recorded, play, ms, speed] of [[10, 15, 30, 4000, 200], [4, 60, 30, 1500, 50]]) {
        sq(x, mode, k++ ? 1000 : 1500);
        const r = record(ms), f = film(), tag = `${MODEL}, S&Q ${recorded} at ${play}`, v = f.of('vide');
        files += 1;
        ok(r.on && r.over && once(r) && r.asked[AUDIO] > 0 && r.thumbs === 3 && r.shrunk === 0 && moviesOn(card).length === files, `${tag}: ${js(r)}, ${moviesOn(card).length} files`);
        ok(r.packet.kind === 1 && r.packet.play === play && r.packet.fps === play && r.packet.speed === speed && r.packet.limited && r.packet.timecode > 0, `${tag}, AVM's init: ${js(r.packet)}`);
        const sound = f.of('soun');
        ok(v.samples.count > 0 && v.samples.count % 15 === 0 && Math.abs(v.samples.count * v.timescale / v.samples.time - 30000 / 1001) < 0.001 && sound && f.of('tmcd') && Math.abs(sound.samples.count / 48000 - v.samples.count * 1.001 / 30) < 0.1,
          `${tag}, the file: ${js(f.m.tracks.map((q) => [q.type, q.samples.count, q.timescale, q.samples.time]))}`);
      }
      s.switch_input('still_movie', 1); ca.pump(); idle(1500);
      wait(() => mv.main_state() === STATE.movie, 5000);
    }
    // [the recorded rate, the playback rate, the group's length, the file's frames a second]
    // (E147 has 240 at 23.976, not at 24.00: 4.3.md 4.3.64's table; its packet says 2398)
    const RATES = [[120, 60, 30, 60000 / 1001], MODEL === 'E147' ? [240, 23, 12, 24000 / 1001] : [240, 24, 12, 24], [100, 25, 12, 25]];
    let first = 0;
    for (const [recorded, play, gop, fps] of RATES) {
      high(recorded, play);
      const r = record(700), f = film(), tag = `${MODEL}, ${recorded} a second at ${play}`;
      files += 1;
      ok(r.on && r.over && once(r) && !r.asked[AUDIO] && r.shrunk === 1 && r.thumbs === 3 && moviesOn(card).length === files, `${tag}: ${js(r)}, ${moviesOn(card).length} files`);
      ok(js(r.packet) === js({ kind: 2, sound: [48000, 16], fps: recorded, play: play === 23 ? 2398 : play, speed: 100, limited: false, size: 1, colours: [1, 1, 0], timecode: 0 }), `${tag}, AVM's init: ${js(r.packet)}`);
      const v = f.of('vide'), n = v.samples.count;
      ok(f.m.tracks.length === 1 && v.format === 'avc1' && v.entry.width === 1920 && v.entry.height === 1080 && Math.abs(n * v.timescale / v.samples.time - fps) < 0.001, `${tag}, the file: ${js(f.m.tracks.map((q) => q.type))}, ${v.entry.width} x ${v.entry.height}, ${n} of ${v.samples.time} / ${v.timescale}`);
      ok(n > 0 && n === r.asked[VIDEO] - gop - 3 && n % gop === 0 && v.samples.sync.every((q, k) => q === 1 + k * gop), `${tag}: ${n} pictures of ${r.asked[VIDEO]} asked, the sync samples ${v.samples.sync}`);
      if (!first) { first = n; plays = files; }
    }
    // an OM-Log movie at the dial's own quality is a normal one
    set(S.mode, 0, 1); set(S.picture_on, 0, 1); set(S.picture, 0, 255); ca.pump(); idle(1000);
    const log = record(1500), f = film();
    files += 1;
    ok(log.on && log.over && once(log) && log.asked[AUDIO] > 0 && f.m.tracks.length === 3 && f.of('vide').samples.count > 25 && moviesOn(card).length === files, `${MODEL}, OM-Log: ${js(log)}, ${js(f.m.tracks.map((q) => [q.type, q.samples.count]))}`);
    set(S.picture_on, 0, 0);
    const used = x.pl.stand_ins_in_use();
    ok(used.includes('S-MVRTHUMB') && used.includes('S-VENC') && !used.includes('S-MOVFILE') && !s.cpu1.problem() && !s.cpu2.problem(), `${MODEL}, the stand-ins: ${used}`);
    // Play Movie of the first high speed one
    const v = lab.sim.m.devices.vdec, gui = () => s.status().gui_name, seen = [];
    press('play');
    ok(wait(() => gui() === MOVIE, 6000), `PLAY: ${gui()}`);
    for (let k = plays; k < files; k++) { press('left'); idle(1500); }
    const had = v.pictures;
    press('ok'); wait(() => gui() === MENU, 4000); idle(600); press('ok');
    wait(() => { const g = gui(); if (g !== seen.at(-1)) seen.push(g); return seen.includes(PLAYING) && g === MOVIE; }, 9000);
    ok(seen.includes(PLAYING) && seen.at(-1) === MOVIE && v.pictures - had === first && !v.refused, `${MODEL}, Play Movie of the first one: ${seen}, ${v.pictures - had} pictures of ${first}, ${js(v.refused)}`);
    // H.265
    press('s1'); wait(() => mv.main_state() === STATE.movie, 5000);
    set(S.codec, 0, 1); ca.pump(); idle(500);
    let err = null;
    try { record(300); } catch (e) { err = e.message; }
    ok(/S-VENC: a recording in H\.265/.test(err ?? ''), `${MODEL}, H.265 at REC: ${err?.slice(0, 300) ?? 'recorded'}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  ended(x);
  // REC at several places in the lab's slices: each one records. The control (early-recbyte): with the copy's recording
  // byte set before the recorder's own query of the time left, one of them does not
  // (E146 loses none at these places)
  for (const x_mutant of [null, ...(MODEL === 'E146' ? [] : ['early-recbyte'])]) {
    let lost = [], n = 0;
    try {
      x = await start({ mvr: 'avm', ...(x_mutant && { x_mutant }) });
      x.high(120, 60);
      for (const ms of [1, 8, 14, 20, 26, 33, 40, 46]) {
        x.idle(ms); n++;
        const r = x.record(200);
        if (!r.asked[0x1001]) { lost.push(ms); break; }
      }
    } catch (e) { lost = [e.message.slice(0, 300)]; }
    ok(x_mutant ? lost.length === 1 : !lost.length && n === 8, `${MODEL}, REC at ${n} places${x_mutant ? `, the control ${x_mutant}` : ''}: not recorded ${lost}`);
    ended(x);
  }
  // the control for E147's second S&Q recording: no frame of the standby between the two
  if (MODEL === 'E147') {
    let r = null;
    try {
      x = await start({ mvr: 'avm', x_mutant: 'no-standbyframe' });
      sq(x, 10, 1500); x.record(1000); sq(x, 4, 1000);
      r = x.record(1000);
    } catch (e) { r = { on: true, error: e.message.slice(0, 300) }; }
    ok(!r.on && r.asked[0x1001] === 1 && !r.asked[0x1003], `${MODEL}, the control no-standbyframe: ${js(r)}`);
    ended(x);
  }
  return { checks: t.checks, bad: t.bad };
}

// the settings of Interval Shooting's movie (477.., docs/hle-gaps/4.8.md 4.8.62): written by the store's own setter
const SETTER = { E143: 0x503EE429, E146: 0x503EA656, E147: 0x503F835F }[MODEL];
const LAPSE = MODEL === 'E147' ? { count: 478, movie: 481, fps: 846, size: 847 } : { count: 478, movie: 481, fps: 845, size: 846 };
// a session with Interval Shooting turned on by the menu and its movie on; run: n pictures and what came of them
async function interval(extra) {
  const { open } = await import('./test_movrec.mjs'), card = (await (await import('../host/card.mjs')).formatCard()).card;
  const x = await open(extra, card), { s, lab, ca, key, idle, pl } = x, enc = lab.sim.m.devices.vdec.encoder, planes = [];
  const wait = (f, ms) => { for (let k = 0; k < ms && !f(); k += 100) idle(100); return !!f(); };
  const press = (k, ms = 300) => { key(k, 'down'); idle(150); key(k, 'up'); idle(ms); };
  const dial = (id, n) => { pl.run_input({ type: 'dial', id, detents: n }); ca.pump(); idle(150); };
  const set = (id, v) => { lab.call(SETTER, { d0: id, d1: v }, null, null, 5e7); s.settle('test: a setting'); };
  if (enc) { const f = enc.planes_of.bind(enc); enc.planes_of = (size) => { const p = f(size); planes.push(p); return p; }; }
  idle(500); pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } }); idle(1000);
  // the menu turns it on, as in test_interval.mjs
  press('menu', 400); for (let k = 0; k < 3; k++) dial('sub', -1);
  idle(300); dial('main', 1);
  for (const k of ['down', 'ok', 'ok', 'down', 'ok']) press(k);
  press('menu', 400); press('menu', 500);
  set(LAPSE.movie, 1);
  // one run of n pictures: the encoder's jobs, the errors of the movie editor's and the files
  const run = (n, fps, size, want) => {
    set(LAPSE.count, n); set(LAPSE.fps, fps); set(LAPSE.size, size);
    const jobs = (enc?.jobs ?? 0), logged = lab.kernel.errors.length, had = moviesOn(card).length, seen = planes.length;
    const refusals = () => lab.kernel.errors.slice(logged).filter((e) => e[0] >>> 24 === 0x41).length;
    key('s1', 'down'); idle(150); key('s2', 'down'); idle(200); key('s2', 'up'); key('s1', 'up');
    wait(() => (want ? moviesOn(card).length > had : refusals() > 0), 4000 + 1500 * n);
    idle(1000);
    const files = moviesOn(card);
    return { jobs: (enc?.jobs ?? 0) - jobs, refused: refusals(), files: files.length - had, bytes: files.at(-1)?.[1], planes: planes.slice(seen) };
  };
  return { ...x, card, enc, wait, press, run, gui: () => s.status().gui_name };
}
export async function moviemodesLapse() {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await interval({ mvr: 'avm' });
    const { s, lab, idle, pl, wait, press, run, gui } = x;
    ok(x.enc && x.enc === s.cpu2.mvrec.encoder, `${MODEL}: one encoder for the recorder and the movie editor`);
    const [HD, FHD, UHD] = [[3, 1280, 720], [6, 1920, 1080], [8, 3840, 2160]];
    const RUNS = [[4, 10, 3, FHD], [3, 30, 1, UHD], [3, 5, 6, MODEL === 'E147' ? FHD : HD], [8, 15, 2, FHD]];
    let first = 0;
    for (const [n, fps, times, [size, w, h]] of RUNS) {
      const r = run(n, fps, size, true), k = 15 * Math.ceil(n * times / 15), tag = `${MODEL}, ${n} pictures at ${fps} a second, ${w} x ${h}`;
      ok(r.files === 1 && r.jobs === k + 18 && !r.refused, `${tag}: ${r.files} files, ${r.jobs} jobs, want ${k + 18}, ${r.refused} refusals`);
      if (!r.files) continue;
      const m = readMov(r.bytes), [v, a] = ['vide', 'soun'].map((q) => m.tracks.find((z) => z.type === q)), c = v.samples.count;
      ok(m.tracks.length === 2 && v.format === 'avc1' && v.entry.width === w && v.entry.height === h && c === k + 15 && Math.abs(c * v.timescale / v.samples.time - 30000 / 1001) < 0.001 && v.samples.sync.every((q, j) => q === 1 + 15 * j) && v.samples.sync.length === c / 15,
        `${tag}, the picture's track: ${c} of ${k + 15}, ${v.entry.width} x ${v.entry.height}, sync ${v.samples.sync}, ${js(m.tracks.map((q) => q.type))}`);
      const [off] = a.samples.at(0), silent = r.bytes.subarray(off, off + 1920 * 4);
      ok(a.format === 'sowt' && Math.abs(a.samples.count / 48000 - c * 1.001 / 30) < 0.06 && silent.every((q) => q === 0), `${tag}, the sound's: ${a.samples.count} samples, ${a.format}, silent ${silent.every((q) => q === 0)}`);
      // the first intra picture: what the planes held, with the 4:3 picture between two black sides
      const [at, bytes] = v.samples.at(0), sample = r.bytes.slice(at, at + bytes), own = r.planes[0], START = [0, 0, 0, 1];
      for (let o = 0; o < bytes;) { const q = (sample[o] << 24 | sample[o + 1] << 16 | sample[o + 2] << 8 | sample[o + 3]) >>> 0; sample.set(START, o); o += 4 + q; }
      // (the parameter sets: the first of each in avcC [ISO/IEC 14496-15 5.3.3.1])
      const o = v.entry.avcC.data + 6, sl = r.bytes[o] << 8 | r.bytes[o + 1], p = o + 3 + sl, pl2 = r.bytes[p] << 8 | r.bytes[p + 1];
      const b = Uint8Array.from([...START, ...r.bytes.subarray(o + 2, o + 2 + sl), ...START, ...r.bytes.subarray(p + 2, p + 2 + pl2), ...sample]);
      const pic = readPicture(b, { sps: new Map(), pps: new Map() }), got = readSliceData(b.subarray(pic.at), pic).planes[0], side = (w - h * 4 / 3) / 2;
      let sides = 0, far = 0, least = 255, most = 0;
      for (let y = 0; y < h; y += 7) for (let z = 0; z < w; z += 3) {
        const q = got[y * w + z];
        far += Math.abs(q - own[0][y * w + z]);
        if (z < side - 2 || z > w - side + 1) sides = Math.max(sides, q); else { least = Math.min(least, q); most = Math.max(most, q); }
      }
      ok(sides < 8 && most - least > 150 && far / (Math.ceil(h / 7) * Math.ceil(w / 3)) < 2, `${tag}, the first picture: sides to ${sides}, the middle ${least} to ${most}, ${far} from its planes`);
      first = c;
    }
    const no = run(3, 12, FHD[0], false);
    ok(no.files === 0 && no.jobs === 0 && no.refused > 0, `${MODEL}, the control, 12 pictures a second: ${no.files} files, ${no.jobs} jobs, ${no.refused} refusals`);
    const used = pl.stand_ins_in_use();
    ok(used.includes('S-VENC') && used.includes('A-IMGPIPE-9') && !used.includes('S-MOVFILE') && !s.cpu1.problem() && !s.cpu2.problem(), `${MODEL}, the stand-ins: ${used}`);
    // Play Movie of the last movie (the three pictures of the control come after it)
    const v = lab.sim.m.devices.vdec, had = v.pictures, seen = [];
    press('play', 2000);
    for (let k = 0; k < 3; k++) press('left', 1500);
    press('ok'); wait(() => gui() === MENU, 4000); idle(600); press('ok');
    wait(() => { const g = gui(); if (g !== seen.at(-1)) seen.push(g); return seen.includes(PLAYING) && g === MOVIE; }, 9000);
    ok(seen.includes(PLAYING) && v.pictures - had === first && !v.refused, `${MODEL}, Play Movie: ${seen}, ${v.pictures - had} pictures of ${first}, ${js(v.refused)}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  ended(x);
  return { checks: t.checks, bad: t.bad };
}

export async function moviemodesLapseDefault() {
  const t = tester(), { ok } = t;
  let x = null;
  try {
    x = await interval({});
    const { s, lab, ca, key, idle, pl, card, wait, press, run, gui } = x, well = () => !s.cpu1.problem() && !s.cpu2.problem();
    const r = run(3, 5, MODEL === 'E147' ? 6 : 3, true), used = pl.stand_ins_in_use();
    ok(!s.cpu2.mvrec && r.files === 1 && r.jobs === 48 && !r.refused && well(), `${MODEL}, no --mvr: ${r.files} files, ${r.jobs} jobs, ${r.refused} refusals, ${s.cpu1.problem()}`);
    ok(used.includes('S-VENC') && used.includes('A-VENCPIC') && !used.includes('S-MOVFILE'), `${MODEL}, no --mvr, the stand-ins: ${used}`);
    const n = r.files && readMov(r.bytes).tracks.find((q) => q.type === 'vide').samples.count;
    ok(n === 45, `${MODEL}, no --mvr: ${n} pictures`);
    // Play Movie of it, the newest one
    const v = lab.sim.m.devices.vdec, had = v.pictures, seen = [];
    press('play', 2000);
    press('ok'); wait(() => gui() === MENU, 4000); idle(600); press('ok');
    wait(() => { const g = gui(); if (g !== seen.at(-1)) seen.push(g); return seen.includes(PLAYING) && g === MOVIE; }, 9000);
    ok(seen.includes(PLAYING) && v.pictures - had === n && !v.refused, `${MODEL}, no --mvr, Play Movie: ${seen}, ${v.pictures - had} pictures of ${n}, ${js(v.refused)}`);
    // a recording behind it is the lab's own file
    press('s1', 1500);
    if (MODEL === 'E147') s.switch_input('still_movie', 1); else s.switch_input('mode_dial', s.status().mode_dial_positions.map((p) => p.name).indexOf('MOVIE'));
    ca.pump(); idle(2000);
    press('rec', 2000); press('rec', 3000);
    const files = moviesOn(card);
    ok(files.length === 2 && new Set(files.map(([name]) => name)).size === 2 && pl.stand_ins_in_use().includes('S-MOVFILE') && well(), `${MODEL}, no --mvr, a recording behind it: ${files.map(([name, b]) => `${name} ${b.length}`)}`);
    ended(x);
    // the control, in a session of its own
    x = await interval({});
    x.lab.sim.m.devices.vdec.encoder = null;
    let err = null;
    try { x.run(3, 5, 6, true); } catch (e) { err = e.message; }
    ok(/core 1 fault.*address 0x99404104/.test(err ?? ''), `${MODEL}, the control, no encoder: ${err?.slice(0, 300) ?? 'no fault'}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  ended(x);
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const rows = [['units', moviemodesUnits()]], only = process.argv.find((a) => ['--native', '--avm', '--lapse'].includes(a));
  if (!process.argv.includes('--units')) {
    rows.push(['the rules', moviemodesRules()]);
    if (!only || only === '--native') rows.push(['--mvr native', await moviemodesNative()]);
    if (!only || only === '--avm') rows.push(['--mvr avm', await moviemodesAvm()]);
    if (!only || only === '--lapse') rows.push(['the time-lapse movie', await moviemodesLapse()], ['without --mvr', await moviemodesLapseDefault()]);
  }
  console.log(`the recorder's other movie modes on ${MODEL}: ${rows.map(([n, r]) => `${n} ${r.checks - r.bad.length}/${r.checks}`).join(', ')}`);
  for (const [, r] of rows) r.bad.forEach((v) => console.log('  ', v));
  process.exit(rows.some(([, r]) => r.bad.length) ? 1 : 0);
}
