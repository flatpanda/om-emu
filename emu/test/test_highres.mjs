#!/usr/bin/env node
// High Res Shot from the REC key (docs/hle-gaps/4.3.md 4.3.75, 4.3.85; src/lab/camapp.mjs takepic_highres,
// src/lab/take.mjs H-ISEQ): REC at the dial's P runs HIGHRES (4.3.50) where MODE_CUSTOM_SW_2 names it, and the next S1 + S2 sends
// TAKE_EXEC command 18, not 11.
//   highResUnits    (no firmware) take_ready_rule's 'highres' on TAKE_EXEC alone; the request noted with the shot of the
//                   packet's +18; refused by name without TAKE_MAIN's still states and at S-TAKERDY's route; a reply to
//                   it refused by name with no picture recorded, command 11's recorded as before; the composition of
//                   eight shifted frames (hirescomp.mjs), the drawing of one (hiresscene.mjs) and the encoder by rows
//                   (jpeg.mjs)
//   highResSession  (E143, E146, E147; --take native) TAKE_MAIN takes 18 in RdyTrig2Wait and goes through StlRdy2 to
//                   HsContTake and HsContRdy: the frame's capture, the next frame's request 7, REC_EXEC_MAIN 19 of Mode
//                   8200, and the frame's hand-over to the pixel-shift merge: ISEQ_MAIN, then ISEQ_PROC take the frame
//                   1 (H-ISEQ), and so the twelve frames, whose merge test_hireshand.mjs follows (4.3.104); at the quality
//                   the camera sets with the mode, RAW + JPEG, one picture on the card (its files: test_hiresraw.mjs).
//                   The controls: the mutant takepic-no-hand (no merge) ends at the pipeline job of ISEQ_PROC's
//                   first image library request, with its kind, masks and addresses, as before 4.3.104; the mutant no-iseq
//                   (the four tasks not started) at the hand-over as before 4.3.85; the mutant takepic-no-highres
//                   (command 18 not noted) ends at StlTake's capture request as before 4.3.75; with High Res Shot turned
//                   off again by a second REC the same S1 + S2 is command 11 and one ordinary picture
//   highResTripod   (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.93) MODE_PIXSHIFT_SR_MENU 1: S1 + S2 sends command 11 and
//                   seven 12s, eight frames are captured and answered, their records of kind 20; at the application's one
//                   request of Mode 4108, for RAW alone (set by hand, MODE_QUALITY 0), REC makes the one .ORI and
//                   composes nothing (4.3.118). The control: TAKE_MAIN's handheld byte (0x62a4b16d) set after its store ends at
//                   ISEQ's first pipeline job, as command 18's
//   highResFile     (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.97; src/lab/hirescomp.mjs, src/lab/rec.mjs tripod_raw,
//                   tripod_job) the same at a JPEG quality, two or three shots in a session, one at each size of MODE_QUALITY:
//                   S-RAWFRAME's pattern read back through the bus in the first and the last row of the frames 1 and 8; DSP
//                   job 8 asked once with the eight frames, its completion's status 0 in REC_IMAGE's packet (E143) and
//                   REC's callback 20; the composed frame against the eight by the formula of A-HIRESCOMP-1; one .JPG
//                   of the size on the card, its picture the scene's; the take-free event 0x040800f0 once, after the
//                   file; stripes of a pixel and a half of the sensor, upright and level, are in the 50M file, and not
//                   with the mutant hires-noshift, a sensor that does not move (docs/hle-gaps/4.3.md 4.3.102); PLAY
//                   opens the last. The control: the mutant hirescomp-fail, a run of the engine that never ends and
//                   which the driver's limit ends with 41233, is that status when the composition returns (E143), and no frame
//   highResDrive    (E143; docs/hle-gaps/4.3.md 4.3.102) the tripod shot with the body IS controller's model (is_mcu
//                   native): the firmware sends the controller's command 0x23 after each frame but the last, with
//                   stageShifts' places
//   highResRaw      (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.103) the same at RAW + JPEG, the quality the camera sets with
//                   the mode: one DCF object of three files, .JPG, .ORF and .ORI; both RAW files by their own TIFF tags, one
//                   strip each to the file's end; the .ORF's decodes to the composed frame as the codec read it, the .ORI's to
//                   the first frame, and the two decoded from the card show the same; each one's preview and the .JPG show
//                   the scene. Controls: the strip's bytes one before it are no stream; the two frames a cell aside do not
//                   agree. On E143 a second shot, the smallest size beside the same .ORF (14 bits: test_hiresraw.mjs)
//   highResRules    (the blocks of E143, E146 and E147) src/fw/facts.mjs iseqTasks, iseqFrames, imageLibrary, dspJob8,
//                   rawNoise, windowFlushes and stageShifts: the init, the four tasks' id words, a frame's two
//                   functions, the library's dispatch and go, the DSP driver's function of job 8 and the library's of
//                   kind 18 (none on E143), the same code on each body, with controls on a changed copy; the board's
//                   hires_pool by the pool's construction and its raw_bank by MM's bank 0 (mmBank0)
//   node emu/test/test_highres.mjs [units|rules|session|tripod|drive|file|raw]
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { FACTS } from '../src/fw/ports.mjs';
import { settingNames } from '../host/setnames.mjs';
import { keepPhoto } from '../src/lab/scenephoto.mjs';
import { notRun } from './testrun.mjs';

const MERGE = /^High Res Shot: TAKE_MAIN hands a frame to the pixel-shift merge \(ISEQ_MAIN, queue 0x[0-9a-f]+, .*no picture is written/;
// the first pipeline job of the merge: the captured Bayer frame, whole, to a quarter of its picture's width and height
// (the tasks run while a reply of S-TAKEREQ settles, whose name then stands before the text)
const JOB = /(?:^|: )High Res Shot: ISEQ_PROC's image library request of kind 0 for the frame 1 of the pixel-shift merge is a development on the pipeline block \(masks A 0x000803d1, B 0x01101001, C 0x00000000; from 0x08000000, 5208 x 3912, to (0x[0-9a-f]{8}), 1296 x 972, format word 0x01000001\): .*no picture is written/;
// DSP job 8's function, its load and its program, and the work buffer it is given; the library's function of kind 18
const JOB8_FN = { E143: { at: 0x504264ad, load: 0x504264cd, program: 0xa5145680 }, E146: { at: 0x50421eaa, load: 0x50421eca, program: 0xa5145680 }, E147: { at: 0x5043017f, load: 0x5043019f, program: 0xa523f600 } };
const JOB8_WORK = { E143: '0x17cefc00', E146: '0x17d84000', E147: '0x26d2d000' };
// the returns of the cache flush in the two functions that move the bus window for REC
const FLUSHES = { E143: [0x5004E871, 0x5004EDF3], E146: [0x500502F3, 0x50050875], E147: [0x50050030, 0x500505B2] };
// the reader of the stage's places for a High Res Shot's frames
const STAGE = { E143: 0x50149FA0, E146: 0x5014DD01, E147: 0x50155091 };
const PASS_AT = { E143: [0x504905FE, 272], E146: [0x50482C95, 296], E147: [0x5049158B, 296] };
const ISEQ = ['ISEQ_MAIN', 'ISEQ_PROC', 'ISEQ_COMP', 'ISEQ_COMP2'];
const UNNOTED = /StlTake's capture request with no take-picture request noted/, REFUSED = /High Res Shot: .*an ordinary frame is not written for it/;
const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };
const RDY_TRIG2_WAIT = 5, STL_RDY2 = 13, HSCONT_TAKE = 25, HSCONT_RDY = 27;   // TAKE_MAIN's states (its table's rows)

export async function highResUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { CamApp, take_ready_rule, TAKERDY_E143 } = await import('../src/lab/camapp.mjs');
  const { TAKE_REQUESTS_E143 } = await import('../src/fw/facts.mjs');
  const Q = { TAKE_EXEC: 0x5A, TAKE_FUNC: 0x5E }, rule = (q, c, tr = TAKE_REQUESTS_E143) => take_ready_rule(q, c, 0, Q, tr);
  ok(TAKERDY_E143.highres === 18 && rule(0x5A, 18) === 'highres' && rule(0x5A, 11) === 'take' && rule(0x5E, 18) === null && rule(0x5A, 18, null) === null,
    `command 18 is High Res Shot's request on TAKE_EXEC alone: ${rule(0x5A, 18)}, ${rule(0x5A, 11)}, ${rule(0x5E, 18)}, ${rule(0x5A, 18, null)}`);
  // the packet at 0x1000: the event queue at +4, +0 0, the shot 7 at +18 (its word at +16 reads 0x00070000)
  const words = { 0x1000: 0, 0x1004: 6, 0x1010: 0x00070000 }, w = [6, 0xF0070000, 18, 0x1000];
  const stub = (still) => {
    const s = { recorded: 0, replies: [] };
    const ca = Object.assign(Object.create(CamApp.prototype), { s: { opts: {}, lab: { sim: { u32: (a) => words[a] ?? 0 } } }, take: { still, reply: (q, x) => s.replies.push([q, x]) }, takepic_held: null, takepic_series: [], takepic_frames: [], takepic_merge: new Set(), takepic_replies: 0, log: [], record_picture() { s.recorded++; if (this.takepic_held) this.takepic_held.used = true; } });
    return Object.assign(s, { ca });
  };
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  const a = stub(true);
  a.ca.takepic_highres(0x5A, w, 'cmd 18');
  ok(a.ca.takepic_held?.id === 7 && a.ca.takepic_held.native && a.ca.takepic_held.highres && !a.ca.takepic_held.captured, `the request noted with the packet's shot: ${JSON.stringify(a.ca.takepic_held)}`);
  ok(/still open/.test(thrown(() => a.ca.takepic_highres(0x5A, w, 'cmd 18'))), 'a second request while the first is open is refused');
  const r = thrown(() => a.ca.takepic_still_reply(6, [0, w[1], w[3]]));
  ok(REFUSED.test(r) && a.recorded === 0 && a.replies.length === 0, `TAKE_MAIN's reply to it: refused, nothing recorded or posted: ${r}, ${a.recorded}, ${a.replies.length}`);
  const c = stub(true);
  c.ca.takepic_held = { q: 0x5A, w: [6, 1, 11, 0x1000], id: 7, used: false, native: true };
  ok(thrown(() => c.ca.takepic_still_reply(6, [0, 1, 0x1000])) === null && c.recorded === 1 && c.replies.length === 1, `the control, command 11's reply: one picture, one reply: ${c.recorded}, ${c.replies.length}`);
  const n = stub(false), t = thrown(() => n.ca.takepic_highres(0x5A, w, 'cmd 18'));
  ok(REFUSED.test(t) && n.ca.takepic_held === null, `without the still states: refused, nothing held: ${t}`);
  const d = stub(false);
  Object.assign(d.ca, { takerdy_on: true, take_requests: TAKE_REQUESTS_E143, takepic_on: true, queue_name: () => 'TAKE_EXEC' });
  const u = thrown(() => d.ca.take_ready(FACTS[MODEL]?.api?.queues?.TAKE_EXEC ?? Q.TAKE_EXEC, w));
  ok(REFUSED.test(u) && d.ca.takepic_held === null, `S-TAKERDY's route: refused, nothing held: ${u}`);
  await composeUnits(ok);
  return { checks, bad };
}

// src/lab/hirescomp.mjs and the bus ranges, without firmware
async function composeUnits(ok) {
  const { compose, placesOf, jobRecord, passRecord, COMPOSED, COMPOSED_BYTES } = await import('../src/lab/hirescomp.mjs');
  const { packRow, unpackRow } = await import('../src/dev/imgraw.mjs');
  const { busRanges } = await import('../src/dev/bus.mjs');
  const { viewParts } = await import('../src/lab/rawframe.mjs');
  // eight frames of stripes three composed pixels wide in all, a pixel and a half of the sensor, upright in the left
  // half and level in the right, each frame at its place; red is 100 and blue 50 brighter. (The places here are a set
  // of the test's own: whole pixels and halves, each parity once)
  const SHIFTS = [[0, 0], [10, 0], [0, 10], [10, 10], [5, 5], [-5, 5], [5, -5], [-5, -5]];
  const MID = 5192, light = (X, Y) => (((X < MID ? X : Y) + 30) % 3 === 0 ? 3000 : 500), colour = (x, y) => (x & 1 ? (y & 1 ? 50 : 0) : y & 1 ? 0 : 100);
  const composed = (shifts) => {
    const line = new Uint16Array(5360), out = new Uint16Array(10480), rows = new Set();
    let off = 0, seen = 0, whole = true;
    compose({ sources: shifts.map((_, k) => (k + 1) * 0x4000000), to: 0x90000000 }, shifts, (at, n) => {
      const k = Math.floor(at / 0x4000000) - 1, y = (at % 0x4000000) / 8576, b = new Uint8Array(n), [sx, sy] = shifts[k].map((v) => v / 5), Y = 2 * y - 16 + sy;
      if (!Number.isInteger(y) || y < 0 || y > 3911) whole = false;
      for (let x = 0; x < 5208; x++) line[x] = light(2 * x - 16 + sx, Y) + colour(x, y);
      packRow(line, b);
      return b;
    }, (at, b) => {
      const Y = (at - 0x90000000) / 16768;
      if (rows.has(Y) || b.length !== 16768) whole = false;
      rows.add(Y);
      if (Y % 97 > 5 && Y < 7790) return;
      unpackRow(b, out);
      for (let X = 0; X < COMPOSED.width; X++) if (Math.abs(X - MID) > 3) { seen++; if (out[X] !== light(X, Y) + colour(X, Y)) off++; }
    });
    return { rows: rows.size, off: off / seen, whole };
  };
  const eight = composed(SHIFTS), none = composed(SHIFTS.map(() => [0, 0]));
  ok(eight.rows === 7792 && eight.whole && eight.off === 0 && COMPOSED_BYTES === 130656256, `stripes finer than a pixel, composed from eight shifted frames, are the scene's: ${JSON.stringify(eight)}, ${COMPOSED_BYTES} bytes`);
  ok(none.rows === 7792 && none.whole && none.off > 0.3, `control: the same frames without the shifts are not: ${JSON.stringify(none)}`);
  ok(placesOf(SHIFTS) && placesOf(SHIFTS.map(([x, y]) => [-y, x])) && [SHIFTS.with(3, [0, 0]), SHIFTS.with(7, [5, 0]), SHIFTS.with(7, [3, 3])].every((v) => placesOf(v) === null), 'a set with a place missing, or off the two kinds of place, makes no whole');
  await rowJpeg(ok);
  await shiftedLight(ok);
  // the job's record, as it is on the bodies (X), and what is refused
  const rec = [0x604c73d5, 0x62d92500, ...Array.from({ length: 8 }, (_, k) => 0xB8000000 + k * 0x1FFEC00), 0x081BBC00, 0x17CEFC00, 10480 * 65536 + 5360, 3912 * 65536 + 5208, 0xA2425980, 0];
  const read = (words) => (a) => words[(a - 0x2000) / 4] ?? 0, with_ = (k, v) => rec.map((x, i) => (i === k ? v : x));
  const J = jobRecord(read(rec), 0x2000, true);
  ok(!J.skip && J.sources[7] === 0xC5FF7400 && J.to === 0x081BBC00 && J.work === 0x17CEFC00, `the job's record: ${JSON.stringify(J)}`);
  ok(/at 14 bits/.test(jobRecord(read(with_(15, 1)), 0x2000, true).skip) && !jobRecord(read(with_(15, 1)), 0x2000, false).skip, 'the 14-bit word with the pitch of 12 bits refused where the record has it');
  ok(/only 5208 x 3912/.test(jobRecord(read(with_(12, 8240 * 65536 + 5360)), 0x2000, true).skip) && /is 0/.test(jobRecord(read(with_(5, 0)), 0x2000, true).skip), 'another pitch, a frame without an address: refused');
  const pass = Object.assign([], { 0: 0x081BBC00, 4: 10480 * 65536 + 1031, 5: 7792 * 65536 + 10384, 22: 0x17F3FC00, 26: 1024 * 65536 });
  const P = passRecord(read(pass), 0x2000), Q = passRecord(read(Object.assign(pass.slice(), { 4: 10440 * 65536 + 1034 })), 0x2000);
  ok(!P.skip && P.from === 0x081BBC00 && P.to === 0x17F3FC00 && P.black === 1024 && !P.single && P.bytes === COMPOSED_BYTES && /the format 1034, 10440/.test(Q.skip), `the pass's record: ${JSON.stringify(P)}, ${Q.skip}`);
  const O = passRecord(read(Object.assign(pass.slice(), { 0: 0xB8000000, 4: 5360 * 65536 + 1031, 5: 3912 * 65536 + 5208 })), 0x2000);
  ok(!O.skip && O.single && O.from === 0xB8000000 && O.bytes === 33549312, `the pass's record over one frame, the .ORI's: ${JSON.stringify(O)}`);
  // the eighth frame on the bus, and a range that begins inside the DRAM
  const bank = [0xC0000000, 0xC7FF6000], G = 0x20000000;
  ok(busRanges(G, { raw_bank: bank }).some(([lo, hi]) => lo === bank[0] && hi === bank[1]) && busRanges(G).every(([, hi]) => hi !== bank[1]), 'the bus has the Bayer bank where the board gives it, and not else');
  let bad = null;
  try { busRanges(G, { raw_bank: [0xB8000000, bank[1]] }); } catch (e) { bad = e.message; }
  ok(/Bayer bank.*above the bus DRAM/.test(bad ?? ''), `a Bayer bank over the DRAM is refused: ${bad}`);
  ok(JSON.stringify(viewParts(0xBFFFB000, 0x8000)) === JSON.stringify([[0xBFFFB000, 0x5000, 0], [0xC0000000, 0x3000, 0x5000]]) && viewParts(0xC1000000, 16).length === 1, 'a frame over the end of the CPU\'s view in two parts');
}

// jpeg.mjs jpegOfRows against encodeJpeg on the same samples, both by the reference decoder
async function rowJpeg(ok) {
  const { jpegOfRows, encodeJpeg, dhtTables } = await import('../src/lab/jpeg.mjs'), { decodeJpeg } = await import('../refs/jpeg.mjs');
  let seed = 7;
  const rnd = () => (seed = Math.imul(seed, 1103515245) + 12345 & 0x7fffffff) / 0x7fffffff, [w, h] = [48, 24];
  // (blocks of noise of every strength, and flat ones)
  const plane = (n, step) => Uint8Array.from({ length: n * h }, (_, i) => { const x = i % n, y = Math.floor(i / n), k = (x >> 3) + 3 * (y >> 3); return k % step === 0 ? 40 + 9 * k : Math.max(0, Math.min(255, 128 + (rnd() - 0.5) * 40 * k)); });
  const planes = [plane(w, 4), plane(w / 2, 2), plane(w / 2, 3)], rows = () => { let y = 0; return (...to) => { to.forEach((r, c) => r.set(planes[c].subarray(y * r.length, (y + 1) * r.length))); y++; }; };
  const own = jpegOfRows([w, h], rows()).bytes, tables = new Map();
  let p = 2, segments = [];
  for (; own[p + 1] !== 0xda; p += 2 + (own[p + 2] << 8 | own[p + 3])) if (own[p + 1] === 0xc4) segments.push(own.subarray(p, p + 2 + (own[p + 2] << 8 | own[p + 3])));
  for (const v of segments) for (const [tc, t] of dhtTables(v)) tables.set(tc, t);
  const plain = encodeJpeg(w, h, planes, { quant: [new Array(64).fill(8), new Array(64).fill(8)], huff: tables });
  // (a coefficient that lies at a half between two steps may go either way: a block in the 36, by less than a step)
  const pic = decodeJpeg(own), same = decodeJpeg(plain), apart = new Set();
  let most = 0;
  pic.components.forEach((c, k) => c.samples.forEach((v, i) => { const d = Math.abs(v - same.components[k].samples[i]); if (d) apart.add(`${k} ${i % c.width >> 3} ${Math.floor(i / c.width) >> 3}`); most = Math.max(most, d); }));
  ok(tables.size === 4 && apart.size <= 1 && most <= 3, `the encoder by rows gives encodeJpeg's picture: ${apart.size} blocks apart, by ${most} at most`);
  const far = pic.components.map((c, k) => c.samples.reduce((a, v, i) => Math.max(a, Math.abs(v - planes[k][i])), 0));
  ok(pic.width === w && pic.height === h && far.every((v) => v <= 24), `its picture by the reference decoder: at most ${far} off`);
  // a size that is no whole MCU: the last column and row go on; and a DHT without a code for a coefficient is refused
  const odd = decodeJpeg(jpegOfRows([20, 10], (y, cb, cr) => { y.fill(90); cb.fill(128); cr.fill(128); }).bytes);
  ok(odd.width === 20 && odd.height === 10 && odd.components[0].samples.every((v) => v === 90), `a picture of 20 x 10: ${odd.width} x ${odd.height}`);
  const table = (tc, vals) => [tc, 0, 0, 0, 0, 0, 0, 0, vals.length, ...new Array(8).fill(0), ...vals], dc = Array.from({ length: 12 }, (_, i) => i), body = [...table(0, dc), ...table(1, dc), ...table(16, [0]), ...table(17, [0])];
  let no = '';
  try { jpegOfRows([16, 8], () => {}, Uint8Array.from([0xff, 0xc4, 0, body.length + 2, ...body])); } catch (e) { no = e.message; }
  ok(/table 0x10 has no code for 161 symbols/.test(no), `tables of the block's end alone are refused: ${no}`);
}

// hiresscene.mjs: a part of the sensor drawn in tiles is the renderer's own frame, but for the noise; and moved
async function shiftedLight(ok) {
  const { sensorLight, ShiftedFrames } = await import('../src/lab/hiresscene.mjs'), { defaultScene, applySceneChange, renderFrame } = await import('../src/lab/scene.mjs');
  const scene = applySceneChange(defaultScene(), { preset: 'chart', focus_m: 1.2, iso: 64 }), [w, h] = [640, 480];
  for (const window of [null, { at: [0.55, 0.45], part: 0.5 }]) {
    const view = { scene, t: 0, window, frame_no: 5 }, want = renderFrame(scene, w, h, 0, 5, 1, window)[2];
    const far = (rows, dx, dy) => { let v = 0; for (let y = 60; y < h - 60; y += 6) for (let x = 60; x < w - 60; x += 6) { let e = 0; for (let k = 0; k < 36; k++) { const i = x + k % 6, j = y + Math.floor(k / 6); e += rows[j][2 * i] - want[j + dy][2 * (i + dx)]; } v = Math.max(v, Math.abs(e / 36)); } return +v.toFixed(1); };
    const at = (d, tile) => sensorLight(view, { full: w, high: h, w, h }, d, 1, tile), one = far(at([0, 0], 128), 0, 0), moved = far(at([3, -2], 640), 3, -2), wrong = far(at([3, -2], 640), 0, 0);
    ok(one <= 6 && moved <= 6 && wrong > 12, `the sensor's light in tiles${window ? ', a part of the frame' : ''}, means of 6 x 6: ${one} levels from the renderer's at most, moved ${moved}; control, taken as not moved: ${wrong}`);
  }
  // a frame's own noise (A-SCENENOISE-1), on the drawing two frames share
  const { rawView } = await import('../src/lab/scene.mjs'), { unpackRow } = await import('../src/dev/imgraw.mjs'), { view, noise } = rawView({ scene, t: 0, window: null, frame_no: 5 }), light = new ShiftedFrames();
  const G = { stride: 640, width: 640, height: 480, crop: [640, 480] }, levels = { black: 256, white: 4095, wb: [264, 128, 128, 225] };
  const sites = (n) => { const d = light.frame(view, { full: w, high: h }, G, levels, [0, 0], n), out = new Uint16Array(w * h); for (let y = 0; y < h; y++) unpackRow(d.subarray(y * 1024, (y + 1) * 1024), out.subarray(y * w, (y + 1) * w)); return out; };
  const [bare, a, b] = [null, noise, { ...noise, seed: noise.seed + 1 / 8 }].map(sites), mean = (f) => f.reduce((s, v) => s + v, 0) / f.length, apart = a.reduce((n, v, i) => n + (v !== b[i]), 0) / a.length;
  ok(light.drawn === 1 && noise.iso === 64 && apart > 0.5 && Math.abs(mean(a) - mean(bare)) < 0.3 && Math.abs(mean(b) - mean(bare)) < 0.3, `two frames of one drawing have a noise each: ${(100 * apart).toFixed(0)} percent of the sites differ, the means ${[bare, a, b].map((f) => mean(f).toFixed(2))}`);
}

export async function highResRules() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs'), path = await import('node:path');
  const { taskStarts, iseqTasks, iseqFrames, imageLibrary, dspJob8, rawNoise, windowFlushes, stageShifts, imageBase, mmBank0 } = await import('../src/fw/facts.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs'), { placesOf } = await import('../src/lab/hirescomp.mjs');
  const { boardOf } = await import('../src/fw/board.mjs');
  // (the pool's construction: `mov BASE,d0; mov SIZE,d1` at this address)
  const POOL = { E143: 0x50535f97, E146: 0x50513138, E147: 0x505222bc };
  const h = (v) => (v >>> 0).toString(16), hs = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? h(v) : v));
  const thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
  // the pixel's pitch: the two properties' rows {u32 0x10000 | id, u32 value}, one behind the other with one value
  const pitchOf = (img) => {
    const v = new DataView(img.buffer, img.byteOffset, img.length), r = [];
    for (let o = 0; o + 16 <= img.length; o += 4) if (v.getUint32(o, true) === 0x1d4f4 && v.getUint32(o + 8, true) === 0x1d504 && v.getUint32(o + 4, true) === v.getUint32(o + 12, true)) r.push(v.getUint32(o + 4, true) / 65536);
    if (r.length !== 1) throw new Error(`the pixel's pitch: ${r.length} places, want one`);
    return r[0];
  };
  // [init, the id words, ISEQ_MAIN's and ISEQ_PROC's entries, their frame functions, the library's dispatch and go]
  const WANT = {
    E143: [0x50863cb5, [0x60042dae, 0x60042e20, 0x60042e1e, 0x60042e26], [0x5086516f, 0x50864ea3], [0x50867d4f, 0x50867ddf], [0x5046d814, 0x504814d2]],
    E146: [0x50877744, [0x60042dd8, 0x60042e48, 0x60042e46, 0x60042e4e], [0x5087ee22, 0x5087eaf1], [0x50881853, 0x508818e3], [0x5045f1b8, 0x5047343d]],
    E147: [0x5087e4d3, [0x60042d58, 0x60042dc8, 0x60042dc6, 0x60042dce], [0x50885bb1, 0x50885880], [0x508885e2, 0x50888672], [0x5046da24, 0x50481cc0]] };
  for (const [m, [init, words, entries, frames, lib]] of Object.entries(WANT)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`High Res Shot's rules on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), taSt = m === 'E143' ? 0x5002C546 : PORTS[m][0x5002C546] ?? 0x5002C546, starts = taskStarts(img, taSt);
    const t = iseqTasks(img, starts), f = iseqFrames(img, ...entries), l = imageLibrary(img);
    ok(t.init === init && t.tasks.map((x) => x.name).join() === ISEQ.join() && t.tasks.map((x) => x.word).join() === words.join(), `${m}: the ISEQ tasks' init and starts ${hs(t)}`);
    ok(f.main_frame === frames[0] && f.proc_frame === frames[1], `${m}: a frame's functions ${hs(f)}`);
    ok(l.dispatch === lib[0] && l.go === lib[1] && l.kind_at === 16, `${m}: the image library's dispatch and go ${hs(l)}`);
    ok(hs(dspJob8(img)) === hs(JOB8_FN[m]), `${m}: the DSP driver's job 8 ${hs(dspJob8(img))}`);
    const { hires_pool: pool, raw_bank: bank } = boardOf(m), at = POOL[m] - 0x50000000, dv = new DataView(img.buffer, img.byteOffset + at, 12);
    ok(dv.getUint16(0) === 0xfccc && dv.getUint16(6) === 0xfccd && dv.getUint32(2, true) === pool[0] && dv.getUint32(8, true) === pool[1] - pool[0], `${m}: the board's hires_pool ${hs(pool)}, the construction's ${h(dv.getUint32(2, true))} + ${h(dv.getUint32(8, true))}`);
    const noise = rawNoise(img), nat = PASS_AT[m][0] - 0x50000000, other18 = (at, v) => { const c = img.slice(); c[nat + at] = v; return rawNoise(c); };
    ok(noise.at === PASS_AT[m][0] && noise.bytes === PASS_AT[m][1], `${m}: the library's function of kind 18 ${hs(noise)}`);
    ok(other18(21, 17) === undefined && other18(12, 0x14) === undefined && other18(25, 0x2c) === undefined, `control: ${m} with another kind there, another size than the stack's or the kind stored elsewhere has no such function`);
    // the stage's places: two kinds that make a whole (hirescomp.mjs placesOf), from the centre; the controls: a row
    // whose two x differ, another count, two such functions
    const st = stageShifts(img), fn = STAGE[m] - 0x50000000, table = new DataView(img.buffer, img.byteOffset).getUint32(fn + 12, true) - imageBase(img).base;
    ok(img[fn] === 0xaa && st?.length === 8 && st[0].join() === '0,0' && placesOf(st) !== null && st.filter((v) => v.every((x) => x % 10 === 0)).length === 4, `${m}: the sensor's eight places ${JSON.stringify(st)}`);
    // the amounts' unit, a third of a um (4.7.73): by the pixel's pitch in um, 16.16, which the body's property list
    // has under 0xd4f4 and 0xd504, each place is within 2 % of a whole number of half pixels; the control: E118's 3.8
    // um
    const pitch = pitchOf(img), halves = (p) => st.flat().every((v) => { const n = 2 * v / 3 / p, k = Math.round(n); return v ? k !== 0 && Math.abs(n / k - 1) < 0.02 : true; });
    ok(Math.abs(pitch - 3.3) < 1e-4 && halves(pitch) && !halves(3.8), `${m}: the places in thirds of a um by the pitch ${pitch} um; control, 3.8 um: ${halves(3.8)}`);
    const other = img.slice(), seven = img.slice(), two = img.slice();
    other[table + 6] ^= 1; seven[fn + 1] = 7; two.set(img.subarray(fn, fn + 34), fn + 0x100);
    ok(/not eight rows/.test(thrown(() => stageShifts(other))) && stageShifts(seven) === undefined && /stageShifts: 2 places/.test(thrown(() => stageShifts(two))), `control: ${m} with an x changed, with seven frames, with the function twice`);
    const fl = windowFlushes(img), changed = img.slice();
    ok(fl?.join() === FLUSHES[m].join(), `${m}: the flushes of the window's two functions ${fl?.map(hs)}`);
    changed[fl[1] - 0x50000000 + 7] = 0x54;
    ok(windowFlushes(changed) === undefined, `control: ${m} with another register written there: ${windowFlushes(changed)}`);
    const b0 = mmBank0(img);
    ok(bank[0] === 0xC0000000 && bank[1] === b0.base + 8 * b0.block, `${m}: the board's raw_bank ${hs(bank)}, MM's bank 0 ${hs(b0)}`);
    if (m !== 'E143') continue;
    // the controls: the starts in another order, no call before them, a queue read and a kind changed, no dispatch
    const k = starts.findIndex((x) => x.name === 'ISEQ_PROC'), swapped = starts.slice();
    [swapped[k], swapped[k + 1]] = [swapped[k + 1], swapped[k]];
    const off = (a) => a - 0x50000000, with_ = (a, v) => { const c = img.slice(); c[off(a)] = v; return c; };
    ok(/in a row/.test(thrown(() => iseqTasks(img, swapped))), 'control: the starts in another order are refused');
    ok(iseqTasks(img, starts.filter((x) => x.name !== 'ISEQ_PROC')) === undefined, 'control: a block without ISEQ_PROC has no such stage');
    ok(/is not call INIT/.test(thrown(() => iseqTasks(with_(0x501e9ad3, 0xcb), starts))), 'control: no call before the first start');
    ok(/0 places of ISEQ_MAIN's queue read/.test(thrown(() => iseqFrames(with_(0x508651ba, 2), ...entries))), 'control: a read under another flag bit');
    ok(/0 places of kind 2/.test(thrown(() => iseqFrames(with_(0x50864fac, 3), ...entries))), 'control: ISEQ_PROC\'s kind changed');
    ok(/0 dispatches/.test(thrown(() => imageLibrary(with_(0x5046d814, 0xcb)))), 'control: the dispatch\'s form changed');
    ok(imageLibrary(with_(0x504814d2, 0xcb)) === undefined, 'control: a dispatch without a go gives no library');
    ok(dspJob8(with_(0x504264e7, 7)) === undefined, 'control: no function of job 8 where its number is another');
    const twice = img.slice(); twice.set(img.subarray(off(0x504264ad), off(0x504264f4)), off(0x50426400));
    ok(/dspJob8: 2 places/.test(thrown(() => dspJob8(twice))), 'control: two functions of job 8 are refused');
  }
  return { checks, bad };
}

export async function openLab(extra = {}, more = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, ...more };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...BODY_OPTS, ...extra }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, dir, ms) => { s.key(k, dir); ca.pump(); idle(ms); };
  return { pl, s, lab, ca, take: ca.take, idle, key };
}

export async function highResSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const ids = settingNames(MODEL), SW2 = ids.id('MODE_CUSTOM_SW_2'), HIGHRES = ids.id('MODE_PIXSHIFT_SR'), MENU = ids.id('MODE_PIXSHIFT_SR_MENU');
  for (const [mutant, recs] of [[null, 1], ['takepic-no-hand', 1], ['no-iseq', 1], ['takepic-no-highres', 1], [null, 2]]) {
    const tag = `${MODEL}, High Res Shot ${recs === 1 ? 'on' : 'on and off again'}${mutant ? `, the mutant ${mutant}` : ''}`;
    let x = null;
    try {
      x = await openLab(mutant ? { x_mutant: mutant } : {});
      const { s, lab, ca, take, idle, key } = x;
      idle(1000);
      const states = Object.values(take.iseq?.tids ?? {}).map((t) => lab.nk.state(t) & 0xF), used = x.pl.stand_ins_in_use().includes('H-ISEQ');
      if (mutant === 'no-iseq') ok(take.iseq === null && !used, `${tag}: the ISEQ tasks are not started`);
      else ok(Object.keys(take.iseq?.tids ?? {}).join() === ISEQ.join() && states.every((k) => k === 4) && used, `${tag}: the four ISEQ tasks wait: ${JSON.stringify(take.iseq?.tids)}, states ${states}, H-ISEQ listed ${used}`);
      if (lab.get(SW2) !== HIGHRES) {   // E147's default is REC (4.3.50): the key's function follows the mode's next change
        const { API_SET } = await import('../src/lab/menu.mjs');
        lab.call(API_SET, { d0: SW2, d1: HIGHRES }, null, null, 50000000);
        s.settle('test MODE_CUSTOM_SW_2');
        const at = s.status().mode_dial_positions.map((p) => p.name), dial = (name) => { s.switch_input('mode_dial', at.indexOf(name)); ca.pump(); idle(1500); };
        idle(300); dial('A'); dial('P');
      }
      for (let k = 0; k < recs; k++) { key('rec', 'down', 100); key('rec', 'up', 1500); }
      ok((lab.get(MENU) !== 0) === (recs === 1), `${tag}: MODE_PIXSHIFT_SR_MENU ${lab.get(MENU)}`);
      key('s1', 'down', 600);
      const r0 = take.requests.length, n0 = ca.card_images(), runs0 = lab.sim.m.devices.imgpipe.runs;
      let stop = null;
      try { key('s2', 'down', 700); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
      const rq = take.requests.slice(r0), pics = ca.card_images() - n0;
      const taken = rq.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && [11, 18].includes(q.command));
      const want = recs === 1 ? 18 : 11;
      ok(taken.length === 1 && taken[0].command === want && taken[0].state === RDY_TRIG2_WAIT, `${tag}: TAKE_MAIN takes command ${want} in RdyTrig2Wait: ${JSON.stringify(taken)}`);
      if (recs === 2) {
        ok(stop === null && pics === 1 && x.pl.phase === 'running', `${tag}: one ordinary picture (${pics}), the session runs on (${x.pl.phase}, ${stop})`);
        continue;
      }
      ok(pics === (mutant ? 0 : 1), `${tag}: ${mutant ? 'no' : 'one'} picture on the card (${pics})`);
      if (mutant === 'takepic-no-highres') { ok(UNNOTED.test(stop ?? ''), `${tag}: ends at the capture request with no request noted: ${stop}`); continue; }
      const iseq = rq.filter((q) => ISEQ.includes(q.task)).map((q) => `${q.dir} ${q.task} ${q.command}${q.dir === 'in' ? ` frame ${q.parameter}` : ''}`);
      if (mutant === 'no-iseq') ok(MERGE.test(stop ?? '') && iseq.length === 0, `${tag}: ends at the merge's own request: ${stop}`);
      else if (!mutant) {
        const n = (re) => iseq.filter((q) => re.test(q)).length;
        ok(stop === null && x.pl.phase === 'running', `${tag}: the session goes on after the merged picture: ${stop}`);
        ok(iseq.slice(0, 2).join() === 'in ISEQ_MAIN 2 frame 1,in ISEQ_PROC 2 frame 1' && n(/^in ISEQ_MAIN 2 /) === 12 && n(/^in ISEQ_PROC 2 /) === 12, `${tag}: ISEQ_MAIN and ISEQ_PROC take twelve frames: ${iseq}`);
        const { hand_luma_runs: hand, luma_runs: planes } = lab.sim.m.devices.imgpipe;
        ok(hand === 12, `${tag}: each developed once on the pipeline block: ${hand}`);
        ok(planes === 0 && !x.pl.stand_ins_in_use().includes('A-IMGPIPE-22'), `${tag}: no run into the image format 3076 (${planes}), and its assumption not listed`);
      } else {
        const job = JOB.exec(stop ?? '');
        ok(job, `${tag}: ends at the merge's first pipeline job: ${stop}`);
        ok(iseq.join() === 'in ISEQ_MAIN 2 frame 1,in ISEQ_PROC 2 frame 1,out ISEQ_PROC 0', `${tag}: ISEQ_MAIN and ISEQ_PROC take the frame 1, then the request of kind 0: ${iseq}`);
        ok(lab.sim.m.devices.imgpipe.runs === runs0, `${tag}: the pipeline block ran nothing for it`);
      }
      if (mutant) ok(ca.takepic_held?.highres && ca.takepic_held.id === 1 && !ca.takepic_held.used && !ca.takepic_held.hand, `${tag}: the request's shot 1 is open, not used, without a merge: ${JSON.stringify({ ...ca.takepic_held, hand: undefined })}`);
      const find = (re) => rq.findIndex((q) => q.dir === 'out' && q.task === 'TAKE_MAIN' && re.test(q.name)), walked = new Set(rq.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN').map((q) => q.state));
      const order = [find(/StlTake, the capture, type 1/), find(/HsContRdy, High Res Shot's next frame, type 4/), rq.findIndex((q) => q.task === 'TAKE_MAIN' && q.name === 'REC_EXEC_MAIN' && q.command === 19 && q.token === 71)];
      ok(order.every((k, i) => k >= 0 && (i === 0 || k > order[i - 1])), `${tag}: the frame's capture, the next frame's request, REC's Mode 8200, in this order: ${order}`);
      ok([STL_RDY2, HSCONT_TAKE, HSCONT_RDY].every((k) => walked.has(k)), `${tag}: TAKE_MAIN through StlRdy2, HsContTake and HsContRdy: states ${[...walked]}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

// a setting to its value v by its descriptor's own value row, as test_hdrshot.mjs sets MODE_BRACKET_HDR
export function setRow({ s, lab, ca, idle }, id, v) {
  const u32 = (a) => lab.sim.u32(a) >>> 0, d = lab.descriptor(id).address, size = u32(d + 12), row = size >>> 16, n = (size & 0xFFFF) / row;
  const k = Array.from({ length: n }, (_, j) => u32(u32(d + 8) + 4 * j)).indexOf(v), S = s.constructor, budget = S.SET_HOOKS;
  S.SET_HOOKS = 1000000;
  try { s.set_group(id, Array.from({ length: row / 4 }, (_, j) => u32(u32(d + 4) + row * k + 4 * j))); } finally { S.SET_HOOKS = budget; }
  ca.pump(); idle(500);
}

export async function highResTripod() {
  const bad = [], ids = settingNames(MODEL), MENU = ids.id('MODE_PIXSHIFT_SR_MENU');
  let checks = 0;
  for (const handheld of [false, true]) {
    const tag = `${MODEL}, tripod mode${handheld ? ', the handheld byte set' : ''}`;
    const ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    let x = null, stop = null;
    try {
      x = await openLab();
      const { s, lab, ca, take, idle, key } = x, rec = s.storage.rec;
      idle(1200);
      setRow(x, MENU, 1);
      ok(lab.get(MENU) === 1 && lab.get(ids.id('MODE_QUALITY')) === 31, `MODE_PIXSHIFT_SR_MENU ${lab.get(MENU)}, MODE_QUALITY ${lab.get(ids.id('MODE_QUALITY'))} with it`);
      if (!handheld) setRow(x, ids.id('MODE_QUALITY'), 0);
      const BYTE = A(0x62A4B16C) + 1, kinds = [], bytes = [], file = ca.takepic_file.bind(ca), capture = ca.takepic_still_capture.bind(ca);
      if (handheld) {
        // TAKE_MAIN's one store of the byte from the shot's settings (`movbu d0,(BYTE)`, E143 0x503b0a22): 1 after it,
        // where it goes on to choose the frame count by both bytes
        const store = [0xfc, 0x82, BYTE & 0xff, (BYTE >>> 8) & 0xff, (BYTE >>> 16) & 0xff, BYTE >>> 24], img = lab.image, at = [];
        for (let p = img.indexOf(0xfc); p >= 0; p = img.indexOf(0xfc, p + 1)) if (store.every((v, i) => img[p + i] === v)) at.push(0x50000000 + p + 6);
        ok(at.length === 1, `one store of the handheld byte: ${at.length}`);
        lab.observe(at[0], () => lab.sim.write(BYTE, Uint8Array.of(1)), 'test handheld byte');
      }
      ca.takepic_still_capture = () => { bytes.push(lab.sim.read(BYTE - 1, 2).join()); capture(); };
      ca.takepic_file = (held) => { kinds.push(`${held.id}:${rec.merge_frame(held.id)}`); return file(held); };
      try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
      const rq = take.requests, c = rq.filter((r) => r.dir === 'in' && r.task === 'TAKE_MAIN' && r.queue === 'TAKE_EXEC').map((r) => r.command);
      const iseq = rq.filter((q) => ISEQ.includes(q.task)).map((q) => `${q.dir} ${q.task} ${q.command}`);
      ok(c.filter((v) => v === 11).length === 1 && c.filter((v) => v === 12).length === 7 && !c.includes(18), `TAKE_MAIN takes command 11 and seven 12s: ${c}`);
      if (handheld) {
        ok(ca.card_images() === 0, `no picture on the card: ${ca.card_images()}`);
        ok(JOB.test(stop ?? '') && iseq.includes('in ISEQ_MAIN 2') && !rec.composition, `ends at ISEQ's first pipeline job, not in REC: ${stop}, ${iseq}`);
        continue;
      }
      ok(ca.release === 8 && ca.takepic_replies === 8 && bytes.length === 8 && bytes.every((b) => b === '1,0'), `eight frames captured and answered, High Res Shot's byte 1 and the handheld one 0 at each: ${ca.release} releases, ${ca.takepic_replies} replies, ${bytes.join(' ')}`);
      ok(kinds.join() === '1:20,2:20,3:20,4:20,5:20,6:20,7:20,8:20' && iseq.length === 0, `the eight records are of kind 20, nothing for ISEQ: ${kinds}, ${iseq}`);
      // (REC makes one frame's file and composes nothing, 0x505420bf, D; the file itself: test_hiresraw.mjs)
      ok(stop === null && rec.images.length === 1 && rec.images[0].encodes.map((e) => e.kind).join() === 'ori' && !rec.images[0].composition?.job, `the application's one request, for a RAW file alone: ${JSON.stringify(rec.images.map((i) => i.encodes))}, ${stop}`);
      ok(['S-RAWSCENE', 'S-RAWTHUMB', 'H-RECWB'].every((v) => x.pl.stand_ins_in_use().includes(v)), 'the stand-ins of the frames are listed');
    } catch (e) { checks++; bad.push(`${tag}: ${e.message.slice(0, 800)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

// The body IS controller's model in S-TAKEREQ's place (is_mcu native, src/lab/ismcu.mjs): the firmware itself moves the
// sensor after each of the eight frames but the last, by the controller's command 0x23 with the places stageShifts
// reads
export async function highResDrive() {
  const bad = [], { stageShifts } = await import('../src/fw/facts.mjs');
  let checks = 0, x = null, stop = null;
  const tag = `${MODEL}, tripod mode with the IS controller`, ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
  try {
    x = await openLab({}, { is_mcu: 'native' });
    const { s, lab, ca, idle, key } = x, log = () => s.is_mcu.mcu.log, at = [];
    idle(1200);
    setRow(x, settingNames(MODEL).id('MODE_PIXSHIFT_SR_MENU'), 1);
    const n0 = log().length, capture = ca.takepic_still_capture.bind(ca);
    ca.takepic_still_capture = () => { capture(); at.push(log().length - n0); };
    try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
    const half = (t, k) => parseInt(t.slice(k + 2, k + 4) + t.slice(k, k + 2), 16) << 16 >> 16;
    const moved = log().slice(n0).map((t, i) => [t.command, i]).filter(([t]) => /^23/.test(t)).map(([t, i]) => ({ place: [half(t, 2), half(t, 6)].join(), after: at.filter((n) => n <= i).length }));
    ok(stop === null && at.length === 8, `eight frames, and no stop at the quality the mode sets, RAW + JPEG: ${at.length}, ${stop}`);
    ok(moved.map((v) => v.place).join(' ') === stageShifts(lab.image).slice(1).join(' ') && moved.map((v) => v.after).join() === '1,2,3,4,5,6,7', `the sensor moves to the second place after the first frame, and so on: ${JSON.stringify(moved)}`);
  } catch (e) { checks++; bad.push(`${tag}: ${e.message.slice(0, 800)}`); } finally { x?.pl.close_session(); }
  return { checks, bad };
}

// A picture of stripes a sensor's pixel and a half wide in all, upright in its left half and level in its right, as the
// scene's (hiresscene.mjs), `full` pixels of the sensor wide at the focal length; and how much of them is in a
// developed luma plane of the full 10368 x 7776: the strength at the stripes' own frequency, 1/3 of a composed pixel,
// over that at the false one a single frame gives them, 1/6
const FINE = { w: 1600, h: 1200, texel: 0.75 };
export function stripes(full, focal_mm) {
  const { w, h, texel } = FINE, rgb = new Uint8Array(3 * w * h);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 3) rgb.fill((x < w / 2 ? x : y) & 1 ? 235 : 20, o, o + 3);
  return { photo: keepPhoto({ w, h, rgb }), photo_mm: full * focal_mm / (w * texel), focus_m: 3 };
}
export function resolved({ samples, width: W, height: H }) {
  const at = (k, f, line, along) => { let a = 0, b = 0; for (let i = -480; i < 480; i++) { let v = 0; for (let j = -40; j < 40; j++) v += samples[along(i, j) + k * line]; a += v * Math.cos(2 * Math.PI * f * i); b += v * Math.sin(2 * Math.PI * f * i); } return Math.hypot(a, b) / 960 / 80 * 2; };
  const mid = [[W / 2 - 600, H / 2], [W / 2 + 600, H / 2]].map(([x, y]) => y * W + x), along = [(i, j) => mid[0] + j * W + i, (i, j) => mid[1] + i * W + j];
  return along.map((f) => [1 / 3, 1 / 6].map((v) => +at(0, v, 0, f).toFixed(1)));
}

// MODE_QUALITY's JPEG values with High Res Shot on, and their sizes at 4:3 (X): the menu's 50M, 25M and the one between
const SIZES = { 31: [10368, 7776], 35: [5760, 4320], 30: [10368, 7776], 32: [8160, 6120], 34: [5760, 4320] };
export async function highResFile() {
  const bad = [], notes = [];
  let checks = 0;
  const { rawFrame, pattern } = await import('../src/lab/rawframe.mjs'), { unpackRow } = await import('../src/dev/imgraw.mjs');
  const { stageShifts } = await import('../src/fw/facts.mjs'), { decodeJpeg } = await import('../src/lab/jpeg.mjs'), { openVolume } = await import('../refs/volume.mjs');
  const ids = settingNames(MODEL), MENU = ids.id('MODE_PIXSHIFT_SR_MENU'), QUALITY = ids.id('MODE_QUALITY');
  // [the mutant, the session's shots: the quality, and what is taken: the park as it is, or the stripes with and
  // without the sensor's shifts (the mutant hires-noshift, set for that shot alone)]
  for (const [mutant, shots] of [[null, [...(ON_LAB_MODEL ? [[32]] : []), [34], [30, 'stripes'], [30, 'stripes', 'hires-noshift']]], ['hirescomp-fail', [[34]]]]) {
    let x = null;
    const tag = `${MODEL}, a High Res Shot's file${mutant ? `, the mutant ${mutant}` : ''}`, ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    try {
      x = await openLab(mutant ? { x_mutant: mutant } : {});
      const { pl, s, lab, ca, idle, key } = x, rec = s.storage.rec, bus = lab.sim.m.devices.bus, vol = () => openVolume((lba, n) => s.storage.card.read(lba, n));
      const get = (at, n) => { const b = new Uint8Array(n); bus.read(at >>> 0, b); return b; }, same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
      idle(1200);
      setRow(x, MENU, 1);
      pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
      idle(400);
      // S-RAWFRAME's pattern in the first and the last frame before the scene's, read back by its bus address
      const back = [], raw = rec.tripod_raw.bind(rec);
      rec.tripod_raw = (id, view, index, ...rest) => {
        if ([1, 8].includes(back.length + 1) && ca.takepic_merges === 0) {
          const G = rec.raw_geometry(), p = pattern(G), w = rawFrame(lab, { id }, G, p, bus), n = p.length / G.height;
          back.push([w.address, !w.outside && [0, G.height - 1].every((y) => same(get(w.address + y * n, n), p.subarray(y * n, (y + 1) * n)))]);
        } else back.push(null);
        return raw(id, view, index, ...rest);
      };
      const free = [], marks = [], status = [], onCard = (name) => { try { return vol().data(vol().find(name)).length; } catch { return null; } };
      lab.observe(A(0x50025095), (l, r) => {
        if (r.d0 >>> 0 === 0x040800F0) free.push([r.d1, onCard(`DCIM/100OMSYS/P101000${ca.images.length}.JPG`)]);
        if (r.d0 >>> 0 === 0x04020011) marks.push(r.d1);
      }, 'test: the module events');
      if (ON_LAB_MODEL) lab.observe(0x5054FEBE, (l, r) => status.push(lab.sim.u32((r.a2 + 208) >>> 0) & 0xFFFF), 'test: the composition returned');
      for (const [k, [q, scene = null, control = null]] of shots.entries()) {
        setRow(x, QUALITY, q);
        if (scene && !control) { const [a, b] = s.lv_frame(); pl.run_input({ type: 'scene', change: stripes(Math.max(5184, 3888 * a / b), s.scene.lens.focal_mm) }); idle(400); }
        s.opts.mutant = control ?? mutant;
        const n0 = ca.card_images(), [w, h] = SIZES[q], t = `shot ${k + 1}, MODE_QUALITY ${lab.get(QUALITY)}${control ? `, the mutant ${control}` : ''}`;
        let stop = null;
        free.length = marks.length = status.length = 0;
        try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
        const im = rec.images.at(-1), C = im?.composition, J = C?.job, file = ca.images.at(-1)?.file;
        ok(stop === null && pl.phase === 'running' && ca.card_images() === n0 + 1 && /\.JPG$/.test(file?.path ?? ''), `${t}: one .JPG on the card, the session goes on: ${ca.card_images() - n0}, ${file?.path}, ${stop}`);
        if (stop !== null) break;
        const want = Array.from({ length: 8 }, (_, i) => 0xB8000000 + 0x1FFEC00 * i);
        ok(C.asked === 1 && C.ended === 1 && J.status === (mutant ? 41233 : 0) && J.in_task && J.sources.join() === want.join() && J.to === 0x081BBC00 && `0x${J.work.toString(16)}` === JOB8_WORK[MODEL], `${t}: DSP job 8 once, in REC_IMAGE's task: ${JSON.stringify({ ...C, job: { ...J, levels: 0 } })}`);
        ok(marks.includes(20) && marks.indexOf(20) < marks.indexOf(50), `${t}: REC's callbacks ${marks}`);
        if (ON_LAB_MODEL) ok(status.join() === (mutant ? '41233' : '0'), `${t}: the packet's status when the composition returns: ${status}`);
        ok(im.steps.set === 2 && im.steps.run === 2 && im.steps.released === 2 && im.encodes.length === 1 && im.results[0].prim.w === w && im.results[0].prim.h === h, `${t}: two runs of the library, one encode of ${w} x ${h}: ${JSON.stringify(im.steps)}, ${JSON.stringify(im.results)}`);
        ok(free.length === 1 && free[0][1] === file.size, `${t}: the take-free event once, with the whole file on the card: ${JSON.stringify(free)}, ${file.size} bytes`);
        ok(!!C.pass === (!ON_LAB_MODEL && !mutant), `${t}: the pass over the composed frame: ${JSON.stringify(C.pass)}`);
        // the composed frame against the eight, by the formula written out, in rows all over it: the pixel (x, y) of a
        // frame at the place (a, b) lies at (2 x - 16 + a / 5, 2 y - 16 + b / 5), a red site from the frames at whole
        // pixels, a blue one from those at halves; and every row of those has all its sites
        const one = new Uint16Array(5360), two = new Uint16Array(10480), three = new Uint16Array(10480), places = stageShifts(lab.image);
        let off = 0, light = 0, met = 0;
        for (let Y = 0; Y < 7792; Y += 487) {
          unpackRow(get(J.to + Y * 16768, 16768), two); unpackRow(get(C.frame + Y * 16768, 16768), three);
          for (let X = 0; X < 10384; X++) { if (three[X] !== two[X]) off++; if (two[X] > 256) light++; }
          if (!control) for (const [f, [a, b]] of places.entries()) {
            const y = (Y + 16 - b / 5) / 2, blue = Y & 1;
            if ((b / 5 & 1) !== blue || (y & 1) !== blue) continue;
            unpackRow(get(want[f] + y * 8576, 8576), one);
            for (let x = blue; x < 5208; x += 2) { const X = 2 * x - 16 + a / 5; if (X < 0 || X >= 10384) continue; met++; if (two[X] !== one[x]) off++; }
          }
        }
        ok(mutant ? light === 0 : off === 0 && light > 80000 && (control || met === 16 * 5192), `${t}: the composed frame's red and blue are the eight frames': ${off} of ${met} off, ${light} above the black level`);
        // the file: its size, and its picture the scene's at the capture, both as means of 16 x 12 cells
        const pic = decodeJpeg(vol().data(vol().find(file.path.slice(3).replaceAll('\\', '/')))), [Y] = pic.components, [sw, sh, rows] = s.picture_frame(ca.views.get(ca.images.at(-1).release));
        ok(pic.width === w && pic.height === h && ca.images.at(-1).size.join() === `${w},${h}`, `${t}: the file's picture is ${pic.width} x ${pic.height}`);
        if (scene) {
          const r = resolved(Y);
          notes.push(`the stripes' strength ${control ?? 'as shifted'} ${JSON.stringify(r)}`);
          ok(r.every(([fine, false_]) => (control ? false_ > 1.5 * fine && false_ > 10 : fine > 5 * false_ && fine > 10)), `${t}: stripes of a pixel and a half are ${control ? 'not ' : ''}in the file, upright and level: ${JSON.stringify(r)}, their own strength and the false one's`);
          continue;
        }
        const cell = (at, W, H, cx, cy) => { let v = 0; for (let j = 0; j < 60; j++) for (let i = 0; i < 60; i++) v += at(Math.floor((cx + (i + 0.5) / 60) * W / 16), Math.floor((cy + (j + 0.5) / 60) * H / 12)); return v / 3600; };
        const cells = Array.from({ length: 192 }, (_, c) => [cell((i, j) => Y.samples[j * Y.width + i], w, h, c % 16, Math.floor(c / 16)), cell((i, j) => rows[j][2 * i], sw, sh, c % 16, Math.floor(c / 16))]);
        const far = Math.max(...cells.map(([a, b]) => Math.abs(a - b))), spread = Math.max(...cells.map(([, b]) => b)) - Math.min(...cells.map(([, b]) => b));
        ok(mutant ? far > 40 : far < 6 && spread > 60, `${t}: the picture against the scene's, 192 cells: at most ${far.toFixed(1)} apart, the scene's spread ${spread.toFixed(0)}`);
      }
      ok(back.length === 8 * shots.length && back.filter(Boolean).length === 2 && back[0][0] === 0xB8000000 && back[7][0] === 0xC5FF7400 && back[0][1] && back[7][1], `the pattern in the frames 1 and 8, first and last row, through the bus: ${JSON.stringify(back)}`);
      const used = pl.stand_ins_in_use(), names = ['S-HIRESCOMP', 'A-HIRESCOMP-1', 'A-HIRESCOMP-3', 'S-DSPENG', 'A-DSPENG-1', 'H-DSPINIT', 'S-DSPLOAD', 'A-BUSWIN-1', 'S-RAWSCENE', 'A-RAWSCENE-1', 'S-JPEGENC'];
      ok(names.every((v) => used.includes(v)) && ['S-RAWNR', 'A-RAWNR-1', 'H-WINDOW'].every((n) => used.includes(n) === (!ON_LAB_MODEL && !mutant)), `the stand-ins in use: ${used.filter((v) => /HIRES|BUSWIN|RAWSCENE|JPEGENC|DSP/.test(v))}`);
      // (the bus alone: the CPU's view of the DRAM ends where the Bayer bank begins)
      const seen = [0xBFFFFFFC, 0xC0000000, 0xC5FF7400].map((a) => { try { lab.sim.read(a, 4); return true; } catch { return false; } });
      ok(seen.join() === 'true,false,false' && bus.span(0xC0000000, 0x7FF6000), `the CPU sees 0xBFFFFFFC and nothing from 0xC0000000 on: ${seen}`);
      const win = [0x98100058, 0x9810004C].map((a) => lab.sim.u32(a) >>> 0);
      ok(win.every((v) => v === 0x17161514) && bus.twin_stores >= 2 * shots.length, `the bus window is back where it was: ${win.map((v) => v.toString(16))}, ${bus.twin_stores} stores of its second word`);
      if (mutant) continue;
      // PLAY: the last file, decoded natively
      let stop = null;
      try { key('play', 'down', 100); key('play', 'up', 4000); } catch (e) { stop = e.message; }
      const d = ca.play_native.decodes.at(-1), [w, h] = SIZES[shots.at(-1)[0]];
      ok(stop === null && s.status().gui_name.startsWith('SS_PLAY_SINGLE') && d?.width === w && d?.height === h, `PLAY opens the last: ${s.status().gui_name}, ${d?.width} x ${d?.height}, ${stop}`);
    } catch (e) { checks++; bad.push(`${tag}: ${e.stack.slice(0, 1200)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad, notes };
}

// how far the picture `pic` (decodeJpeg's) is from the frame [w, h, rows], as means of 16 x 12 cells: {far, spread: the
// frame's}. The files' 8 x 8 block means take in both sides of the chart's edges: about 3 percent of the spread (X)
export function against(pic, [sw, sh, rows]) {
  const [Y] = pic.components, cell = (at, W, H, cx, cy) => { let v = 0; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) v += at(Math.floor((cx + (i + 0.5) / 20) * W / 16), Math.floor((cy + (j + 0.5) / 20) * H / 12)); return v / 400; };
  const cells = Array.from({ length: 192 }, (_, c) => [cell((i, j) => Y.samples[j * Y.width + i], pic.width, pic.height, c % 16, Math.floor(c / 16)), cell((i, j) => rows[j][2 * i], sw, sh, c % 16, Math.floor(c / 16))]);
  return { far: Math.max(...cells.map(([a, b]) => Math.abs(a - b))), spread: Math.max(...cells.map(([, b]) => b)) - Math.min(...cells.map(([, b]) => b)) };
}

export async function highResRaw() {
  const bad = [];
  let checks = 0;
  const { ifd } = await import('./test_raw.mjs'), { PARAMS, decode, unpackRow } = await import('../src/dev/ciccodec.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs'), { openVolume } = await import('../refs/volume.mjs');
  const ids = settingNames(MODEL), MENU = ids.id('MODE_PIXSHIFT_SR_MENU'), QUALITY = ids.id('MODE_QUALITY');
  let x = null;
  const tag = `${MODEL}, a High Res Shot as RAW + JPEG`, ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
  try {
    x = await openLab();
    const { pl, s, lab, ca, idle, key } = x, rec = s.storage.rec, { bus, cic } = lab.sim.m.devices, vol = () => openVolume((lba, n) => s.storage.card.read(lba, n));
    const text = (b, at, n) => String.fromCharCode(...b.subarray(at, at + n)), names = () => { const v = vol(), d = v.find('DCIM/100OMSYS'); return d ? v.list(d).map((e) => e.name).filter((n) => /^P101/.test(n)).sort().join() : ''; };
    const shoot = () => { try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); return null; } catch (e) { return e.message; } };
    // the frames as the codec reads them, in rows of `width` 16-bit pixels: the composed one's buffer is used again later
    const read = [], code = cic.code;
    cic.code = function (run) {
      const [width, height, pitch] = read.length % 2 ? [5220, 3912, 8576] : [10400, 7792, 16768], px = new Uint16Array(width * height), b = new Uint8Array(width / 10 * 16);
      for (let y = 0; y < height; y++) { bus.read((run.src + y * pitch) >>> 0, b); unpackRow(b, 0, px, y * width, width); }
      read.push({ src: run.src, px });
      return code.call(this, run);
    };
    idle(1200);
    setRow(x, MENU, 1);
    pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
    idle(400);
    for (const [k, q] of (ON_LAB_MODEL ? [31, 35] : [31]).entries()) {
      if (lab.get(QUALITY) !== q) setRow(x, QUALITY, q);
      const n0 = ca.card_images(), t = `shot ${k + 1}, MODE_QUALITY ${lab.get(QUALITY)}`, base = `P101000${k + 1}`;
      read.length = 0;
      const stop = shoot(), im = rec.images.at(-1), img = ca.images.at(-1);
      ok(stop === null && pl.phase === 'running' && ca.card_images() === n0 + 1 && names() === Array.from({ length: k + 1 }, (_, i) => ['JPG', 'ORF', 'ORI'].map((e) => `P101000${i + 1}.${e}`)).flat().join(), `${t}: one picture of three files on the card, the session goes on: ${names()}, ${stop}`);
      if (stop !== null) break;
      ok(im.files.map((f) => f.path.slice(-3)).join() === 'ORI,ORF,JPG' && im.encodes.map((e) => e.kind).join() === 'orf,jpeg,ori' && im.steps.set === 4 && im.steps.run === 4 && im.steps.released === 4 && im.reply.addr === im.encodes[0].addr, `${t}: the order of the frames and of the files: ${JSON.stringify(im.encodes)}, ${im.files.map((f) => f.path)}`);
      const C = im.composition;
      ok(read.map((r) => r.src).join() === [C.job.to, C.job.sources[0]].join() && !!C.pass === !ON_LAB_MODEL && !!C.single === !ON_LAB_MODEL && (ON_LAB_MODEL || C.single.from === C.job.sources[0]), `${t}: the codec reads the composed frame, then the first of the eight: ${read.map((r) => r.src.toString(16))}; the passes ${JSON.stringify([C.pass, C.single])}`);
      const scene = s.picture_frame(ca.views.get(img.release)), file = (e) => { const v = vol(), d = v.find(`DCIM/100OMSYS/${base}.${e}`); return v.data(d).subarray(0, d.size); };
      // a RAW file: its header, its strip and the frame that decodes from it, its preview
      const orf = (e, width, height, size) => {
        const b = file(e), i0 = ifd(b, new DataView(b.buffer, b.byteOffset).getUint32(4, true)), mn = ifd(b, i0[0x8769].v)[0x927c].at, m = ifd(b, mn + 16, mn), sub = (g) => ifd(b, mn + m[g].v, mn);
        const ip = sub(0x2040), cs = sub(0x2020), at = i0[0x111].v, n = i0[0x117].v, frame = { width, height, depth: 12 }, px = (from) => { try { return decode(b.subarray(from, from + n), frame, PARAMS); } catch (err) { return err.message; } };
        ok(text(b, 0, 4) === 'IIRO' && text(b, mn, 9) === 'OM SYSTEM' && i0[0x103].v === 1 && ip[0x620].v === 3, `${t}: the .${e}'s header: ${text(b, 0, 4)}, ${text(b, mn, 9)}, Compression ${i0[0x103].v}, 0x0620 ${ip[0x620].v}`);
        ok(i0[0x100].v === width && i0[0x101].v === height && at + n === b.length, `${t}: the .${e} is ${i0[0x100].v} x ${i0[0x101].v}, one strip of ${n} bytes at ${at} to its end, ${b.length}`);
        const got = px(at), pv = decodeJpeg(b.subarray(mn + cs[0x101].v, mn + cs[0x101].v + cs[0x102].v)), near = against(pv, scene);
        ok(typeof got !== 'string' && typeof px(at - 1) === 'string', `${t}: the .${e}'s strip decodes, (control) from one byte before it not: ${typeof got === 'string' ? got : 'ok'}, ${typeof px(at - 1)}`);
        ok(`${pv.width},${pv.height}` === size && near.far < near.spread / 20 && near.spread > 200, `${t}: the .${e}'s preview, ${pv.width} x ${pv.height}, against the scene: at most ${near.far.toFixed(1)} apart of ${near.spread.toFixed(0)}`);
        return got;
      };
      const big = orf('ORF', 10400, 7792, '3200,2400'), one = orf('ORI', 5220, 3912, '1600,1200');   // (the lab's still, as in any .ORF)
      const differ = (a, b) => { if (a.length !== b?.length) return NaN; let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
      ok(differ(big, read[0]?.px) === 0 && differ(one, read[1]?.px) === 0, `${t}: the strips are the frames the codec read: ${differ(big, read[0]?.px)} and ${differ(one, read[1]?.px)} pixels differ`);
      // the .ORF's frame shows what the .ORI's does, whatever the composition adds: red and blue sites at the same places,
      // (x, y) at (2 x - 16, 2 y - 16), as means of 16 x 12 cells
      const means = (site, at) => Array.from({ length: 192 }, (_, c) => { let v = 0, n = 0; for (let Y = Math.floor(c / 16) * 648 + 8; Y < (Math.floor(c / 16) + 1) * 648; Y += 20) for (let X = c % 16 * 648 + 8; X < (c % 16 + 1) * 648; X += 20) { v += at(X + site, Y + site); n++; } return v / n; });
      const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i]))), sites = [0, 1].map((site) => [means(site, (X, Y) => big[Y * 10400 + X]), means(site, (X, Y) => one[(2 * ((Y + 16) >> 2) + (Y & 1)) * 5220 + 2 * ((X + 16) >> 2) + (X & 1)])]);
      const span = Math.min(...sites.map(([, b]) => Math.max(...b) - Math.min(...b))), miss = Math.max(...sites.map(([a, b]) => apart(a, b))), wrong = Math.min(...sites.map(([a, b]) => apart(a, [...b.slice(1), b[0]])));
      ok(span > 500 && miss < span / 20 && wrong > span / 4, `${t}: the .ORF's frame shows the .ORI's: at most ${miss.toFixed(1)} apart of ${span.toFixed(0)}, (control) a cell aside ${wrong.toFixed(1)}`);
      const pic = decodeJpeg(file('JPG')), near = against(pic, scene), [w, h] = SIZES[q];
      ok(pic.width === w && pic.height === h && img.size.join() === `${w},${h}` && /\.JPG$/.test(img.file.path) && near.far < near.spread / 20 && near.spread > 200, `${t}: the .JPG is ${pic.width} x ${pic.height}, the picture's file ${img.file.path}, at most ${near.far.toFixed(1)} from the scene`);
    }
    const used = pl.stand_ins_in_use(), want = ['S-CIC', 'S-HIRESCOMP', 'A-HIRESCOMP-1', 'S-RAWSCENE', 'S-JPEGENC'];
    ok(want.every((v) => used.includes(v)), `the stand-ins in use: ${used.filter((v) => /HIRES|CIC|RAWSCENE|JPEGENC/.test(v))}`);
  } catch (e) { checks++; bad.push(`${tag}: ${e.stack.slice(0, 1200)}`); } finally { x?.pl.close_session(); }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = { units: highResUnits, rules: highResRules, session: highResSession, tripod: highResTripod, drive: highResDrive, file: highResFile, raw: highResRaw };
  let bad = 0;
  for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) {
    if (!parts[k]) { console.error(`test_highres.mjs: ${k}: not units, rules, session, tripod, drive, file or raw`); process.exit(2); }
    const r = await parts[k]();
    console.log(`High Res Shot ${k} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
    [...r.bad, ...(r.notes ?? [])].forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
