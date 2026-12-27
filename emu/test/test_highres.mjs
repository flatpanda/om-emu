#!/usr/bin/env node
// High Res Shot from the REC key (docs/hle-gaps/4.3.md 4.3.75, 4.3.85; src/lab/camapp.mjs takepic_highres,
// src/lab/take.mjs H-ISEQ): REC at the dial's P runs HIGHRES (4.3.50) where MODE_CUSTOM_SW_2 names it, and the next S1 + S2 sends
// TAKE_EXEC command 18, not 11.
//   highResUnits    (no firmware) take_ready_rule's 'highres' on TAKE_EXEC alone; the request noted with the shot of the
//                   packet's +18; refused by name without TAKE_MAIN's still states and at S-TAKERDY's route; a reply to
//                   it refused by name with no picture recorded, command 11's recorded as before
//   highResSession  (E143, E146, E147; --take native) TAKE_MAIN takes 18 in RdyTrig2Wait and goes through StlRdy2 to
//                   HsContTake and HsContRdy: the frame's capture, the next frame's request 7, REC_EXEC_MAIN 19 of Mode
//                   8200, and the frame's hand-over to the pixel-shift merge: ISEQ_MAIN, then ISEQ_PROC take the frame
//                   1 (H-ISEQ), and the session ends by name at the pipeline job of ISEQ_PROC's image library request,
//                   with its kind, masks and addresses and no picture on the card. The controls: the mutant no-iseq (the
//                   four tasks not started) ends at the hand-over as before 4.3.85; the mutant takepic-no-highres
//                   (command 18 not noted) ends at StlTake's capture request as before 4.3.75; with High Res Shot turned
//                   off again by a second REC the same S1 + S2 is command 11 and one ordinary picture
//   highResTripod   (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.93) MODE_PIXSHIFT_SR_MENU 1: S1 + S2 sends command 11 and
//                   seven 12s, eight frames are captured and answered, their records of kind 20; at the application's one
//                   request of Mode 4108 the session ends by name for the quality the camera sets with it, RAW + JPEG, no
//                   picture on the card. The control: TAKE_MAIN's handheld byte (0x62a4b16d) set after its store ends at
//                   ISEQ's first pipeline job, as command 18's
//   highResFile     (E143, E146, E147; docs/hle-gaps/4.3.md 4.3.97; src/lab/hirescomp.mjs, src/lab/rec.mjs tripod_raw,
//                   tripod_job) the same at a JPEG quality, two or three shots in a session, one at each size of MODE_QUALITY:
//                   S-RAWFRAME's pattern read back through the bus in the first and the last row of the frames 1 and 8; DSP
//                   job 8 asked once with the eight frames, its completion's status 0 in REC_IMAGE's packet (E143) and
//                   REC's callback 20; the composed frame against the first by the formula of A-HIRESCOMP-1; one .JPG of
//                   the size on the card, its picture the scene's; the take-free event 0x040800f0 once, after the file;
//                   PLAY opens the last. The control: the mutant hirescomp-fail, a run of the engine that never ends and
//                   which the driver's limit ends with 41233, is that status when the composition returns (E143), and no frame
//   highResRules    (the blocks of E143, E146 and E147) src/fw/facts.mjs iseqTasks, iseqFrames, imageLibrary, dspJob8,
//                   composedPass and windowFlushes: the init, the four tasks' id words, a frame's two functions, the library's dispatch and go,
//                   the DSP driver's function of job 8 and the library's of kind 18 (none on E143), the same code on each
//                   body, with controls on a changed copy; the board's hires_pool by the pool's construction and its
//                   raw_bank by MM's bank 0 (mmBank0)
//   node emu/test/test_highres.mjs [units|rules|session|tripod|file]
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { FACTS } from '../src/fw/ports.mjs';
import { settingNames } from '../host/setnames.mjs';
import { notRun } from './testrun.mjs';

const MERGE = /^High Res Shot: TAKE_MAIN hands a frame to the pixel-shift merge \(ISEQ_MAIN, queue 0x[0-9a-f]+, .*no picture is written/;
// the first pipeline job of the merge: the captured Bayer frame, whole, to a quarter of its picture's width and height
// (the tasks run while a reply of S-TAKEREQ settles, whose name then stands before the text)
const JOB = /(?:^|: )High Res Shot: ISEQ_PROC's image library request of kind 0 for the frame 1 of the pixel-shift merge is a development on the pipeline block \(masks A 0x000803d1, B 0x01101001, C 0x00000000; from 0x08000000, 5208 x 3912, to (0x[0-9a-f]{8}), 1296 x 972, format word 0x01000001\): .*no picture is written/;
// the application's request at the quality MODE_PIXSHIFT_SR_MENU sets with it
const RAWJPEG = /^S-RECREQ: a High Res Shot of the file type 5 \(RAW \+ JPEG\): only its JPEG is read/;
// DSP job 8's function, its load and its program, and the work buffer it is given; the library's function of kind 18
const JOB8_FN = { E143: { at: 0x504264ad, load: 0x504264cd, program: 0xa5145680 }, E146: { at: 0x50421eaa, load: 0x50421eca, program: 0xa5145680 }, E147: { at: 0x5043017f, load: 0x5043019f, program: 0xa523f600 } };
const JOB8_WORK = { E143: '0x17cefc00', E146: '0x17d84000', E147: '0x26d2d000' };
// the returns of the cache flush in the two functions that move the bus window for REC
const FLUSHES = { E143: [0x5004E871, 0x5004EDF3], E146: [0x500502F3, 0x50050875], E147: [0x50050030, 0x500505B2] };
const PASS_AT = { E143: undefined, E146: 0x50482C95, E147: 0x5049158B };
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
  const { compose, jobRecord, passRecord, COMPOSED, COMPOSED_BYTES } = await import('../src/lab/hirescomp.mjs');
  const { packRow, unpackRow } = await import('../src/dev/imgraw.mjs');
  const { busRanges } = await import('../src/dev/bus.mjs');
  const { viewParts } = await import('../src/lab/rawframe.mjs');
  // a frame whose pixel (x, y) is worth 7 x + 13 y, in 12 bits: the composed pixel (X, Y) is the frame's of the same place
  // in the quad ((X + 16) >> 2, (Y + 16) >> 2)
  const px = (x, y) => (7 * x + 13 * y) & 4095, rows = new Map(), line = Uint16Array.from({ length: 5360 }, () => 0), out = new Uint16Array(10480);
  let reads = 0;
  compose({ sources: [0x1000], to: 0x90000000 }, (at, n) => {
    const y = (at - 0x1000) / 8576, b = new Uint8Array(n);
    reads += 1;
    for (let x = 0; x < 5208; x++) line[x] = px(x, y);
    packRow(line, b);
    return b;
  }, (at, b) => { const y = (at - 0x90000000) / 16768; if (rows.has(y)) reads = NaN; rows.set(y, [0, 1, 2, 3, 24, 5000, 7790, 7791].includes(y) ? b.slice() : b.length); });
  let off = 0;
  for (const [Y, b] of rows) {
    if (typeof b === 'number') continue;
    unpackRow(b, out);
    for (let X = 0; X < COMPOSED.width; X++) if (out[X] !== px(2 * ((X + 16) >> 2) + (X & 1), 2 * ((Y + 16) >> 2) + (Y & 1))) off++;
  }
  ok(rows.size === 7792 && reads === 3896 && off === 0 && COMPOSED_BYTES === 130656256, `the composed frame's rows ${rows.size}, from ${reads} of the frame's, ${off} pixels off, ${COMPOSED_BYTES} bytes`);
  // the job's record, as it is on the bodies (X), and what is refused
  const rec = [0x604c73d5, 0x62d92500, ...Array.from({ length: 8 }, (_, k) => 0xB8000000 + k * 0x1FFEC00), 0x081BBC00, 0x17CEFC00, 10480 * 65536 + 5360, 3912 * 65536 + 5208, 0xA2425980, 0];
  const read = (words) => (a) => words[(a - 0x2000) / 4] ?? 0, with_ = (k, v) => rec.map((x, i) => (i === k ? v : x));
  const J = jobRecord(read(rec), 0x2000, true);
  ok(!J.skip && J.sources[7] === 0xC5FF7400 && J.to === 0x081BBC00 && J.work === 0x17CEFC00, `the job's record: ${JSON.stringify(J)}`);
  ok(/14 bits/.test(jobRecord(read(with_(15, 1)), 0x2000, true).skip) && !jobRecord(read(with_(15, 1)), 0x2000, false).skip, 'the 14-bit word refused where the record has it');
  ok(/only 5208 x 3912/.test(jobRecord(read(with_(12, 8240 * 65536 + 5360)), 0x2000, true).skip) && /is 0/.test(jobRecord(read(with_(5, 0)), 0x2000, true).skip), 'another pitch, a frame without an address: refused');
  const pass = Object.assign([], { 0: 0x081BBC00, 4: 10480 * 65536 + 1031, 5: 7792 * 65536 + 10384, 22: 0x17F3FC00, 26: 1024 * 65536 });
  const P = passRecord(read(pass), 0x2000), Q = passRecord(read(Object.assign(pass.slice(), { 4: 10440 * 65536 + 1034 })), 0x2000);
  ok(!P.skip && P.from === 0x081BBC00 && P.to === 0x17F3FC00 && P.black === 1024 && /the format 1034, 10440/.test(Q.skip), `the pass's record: ${JSON.stringify(P)}, ${Q.skip}`);
  // the eighth frame on the bus, and a range that begins inside the DRAM
  const bank = [0xC0000000, 0xC7FF6000], G = 0x20000000;
  ok(busRanges(G, { raw_bank: bank }).some(([lo, hi]) => lo === bank[0] && hi === bank[1]) && busRanges(G).every(([, hi]) => hi !== bank[1]), 'the bus has the Bayer bank where the board gives it, and not else');
  let bad = null;
  try { busRanges(G, { raw_bank: [0xB8000000, bank[1]] }); } catch (e) { bad = e.message; }
  ok(/Bayer bank.*above the bus DRAM/.test(bad ?? ''), `a Bayer bank over the DRAM is refused: ${bad}`);
  ok(JSON.stringify(viewParts(0xBFFFB000, 0x8000)) === JSON.stringify([[0xBFFFB000, 0x5000, 0], [0xC0000000, 0x3000, 0x5000]]) && viewParts(0xC1000000, 16).length === 1, 'a frame over the end of the CPU\'s view in two parts');
}

export async function highResRules() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs'), path = await import('node:path');
  const { taskStarts, iseqTasks, iseqFrames, imageLibrary, dspJob8, composedPass, windowFlushes, mmBank0 } = await import('../src/fw/facts.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  // (the pool's construction: `mov BASE,d0; mov SIZE,d1` at this address)
  const POOL = { E143: 0x50535f97, E146: 0x50513138, E147: 0x505222bc };
  const h = (v) => (v >>> 0).toString(16), hs = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? h(v) : v));
  const thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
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
    const pool = (m === MODEL ? BOARD : MODELS[m].board)?.hires_pool, at = POOL[m] - 0x50000000, dv = new DataView(img.buffer, img.byteOffset + at, 12);
    if (pool) ok(dv.getUint16(0) === 0xfccc && dv.getUint16(6) === 0xfccd && dv.getUint32(2, true) === pool[0] && dv.getUint32(8, true) === pool[1] - pool[0], `${m}: the board's hires_pool ${hs(pool)}, the construction's ${h(dv.getUint32(2, true))} + ${h(dv.getUint32(8, true))}`);
    else ok(m === 'E143', `${m}: the board gives no hires_pool`);
    ok(composedPass(img) === PASS_AT[m], `${m}: the library's function of kind 18 ${hs(composedPass(img))}`);
    if (m !== 'E143') {
      const c = img.slice(); c[PASS_AT[m] - 0x50000000 + 21] = 17;
      ok(composedPass(c) === undefined, `control: ${m} with another kind there has no such function`);
    }
    const fl = windowFlushes(img), changed = img.slice();
    ok(fl?.join() === FLUSHES[m].join(), `${m}: the flushes of the window's two functions ${fl?.map(hs)}`);
    changed[fl[1] - 0x50000000 + 7] = 0x54;
    ok(windowFlushes(changed) === undefined, `control: ${m} with another register written there: ${windowFlushes(changed)}`);
    const bank = (m === MODEL ? BOARD : MODELS[m].board)?.raw_bank, b0 = mmBank0(img);
    if (bank) ok(bank[0] === 0xC0000000 && bank[1] === b0.base + 8 * b0.block, `${m}: the board's raw_bank ${hs(bank)}, MM's bank 0 ${hs(b0)}`);
    else ok(m !== MODEL, `${m}: the board gives no raw_bank`);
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
    ok(dspJob8(with_(0x504264e7, 7)) === undefined, 'control: no function of job 8 where its number is another');
    const twice = img.slice(); twice.set(img.subarray(off(0x504264ad), off(0x504264f4)), off(0x50426400));
    ok(/dspJob8: 2 places/.test(thrown(() => dspJob8(twice))), 'control: two functions of job 8 are refused');
  }
  return { checks, bad };
}

async function open(extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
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
  for (const [mutant, recs] of [[null, 1], ['no-iseq', 1], ['takepic-no-highres', 1], [null, 2]]) {
    const tag = `${MODEL}, High Res Shot ${recs === 1 ? 'on' : 'on and off again'}${mutant ? `, the mutant ${mutant}` : ''}`;
    let x = null;
    try {
      x = await open(mutant ? { x_mutant: mutant } : {});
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
      ok(pics === 0, `${tag}: no picture on the card (${pics})`);
      if (mutant === 'takepic-no-highres') { ok(UNNOTED.test(stop ?? ''), `${tag}: ends at the capture request with no request noted: ${stop}`); continue; }
      const iseq = rq.filter((q) => ISEQ.includes(q.task)).map((q) => `${q.dir} ${q.task} ${q.command}${q.dir === 'in' ? ` frame ${q.parameter}` : ''}`);
      if (mutant) ok(MERGE.test(stop ?? '') && iseq.length === 0, `${tag}: ends at the merge's own request: ${stop}`);
      else {
        const job = JOB.exec(stop ?? '');
        ok(job, `${tag}: ends at the merge's first pipeline job: ${stop}`);
        ok(iseq.join() === 'in ISEQ_MAIN 2 frame 1,in ISEQ_PROC 2 frame 1,out ISEQ_PROC 0', `${tag}: ISEQ_MAIN and ISEQ_PROC take the frame 1, then the request of kind 0: ${iseq}`);
        ok(lab.sim.m.devices.imgpipe.runs === runs0, `${tag}: the pipeline block ran nothing for it`);
      }
      ok(ca.takepic_held?.highres && ca.takepic_held.id === 1 && !ca.takepic_held.used, `${tag}: the request's shot 1 is open and unused: ${JSON.stringify(ca.takepic_held)}`);
      const find = (re) => rq.findIndex((q) => q.dir === 'out' && q.task === 'TAKE_MAIN' && re.test(q.name)), walked = new Set(rq.filter((q) => q.dir === 'in' && q.task === 'TAKE_MAIN').map((q) => q.state));
      const order = [find(/StlTake, the capture, type 1/), find(/HsContRdy, High Res Shot's next frame, type 4/), rq.findIndex((q) => q.task === 'TAKE_MAIN' && q.name === 'REC_EXEC_MAIN' && q.command === 19 && q.token === 71)];
      ok(order.every((k, i) => k >= 0 && (i === 0 || k > order[i - 1])), `${tag}: the frame's capture, the next frame's request, REC's Mode 8200, in this order: ${order}`);
      ok([STL_RDY2, HSCONT_TAKE, HSCONT_RDY].every((k) => walked.has(k)), `${tag}: TAKE_MAIN through StlRdy2, HsContTake and HsContRdy: states ${[...walked]}`);
    } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

// a setting to its value v by its descriptor's own value row, as test_hdrshot.mjs sets MODE_BRACKET_HDR
function setRow({ s, lab, ca, idle }, id, v) {
  const u32 = (a) => lab.sim.u32(a) >>> 0, d = lab.descriptor(id).address, size = u32(d + 12), row = size >>> 16, n = (size & 0xFFFF) / row;
  const k = Array.from({ length: n }, (_, j) => u32(u32(d + 8) + 4 * j)).indexOf(v), S = s.constructor, budget = S.SET_HOOKS;
  S.SET_HOOKS = 1000000;
  try { s.set_group(id, Array.from({ length: row / 4 }, (_, j) => u32(u32(d + 4) + row * k + 4 * j))); } finally { S.SET_HOOKS = budget; }
  ca.pump(); idle(500);
}

export async function highResTripod() {
  const bad = [], MENU = settingNames(MODEL).id('MODE_PIXSHIFT_SR_MENU');
  let checks = 0;
  for (const handheld of [false, true]) {
    const tag = `${MODEL}, tripod mode${handheld ? ', the handheld byte set' : ''}`;
    const ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    let x = null, stop = null;
    try {
      x = await open();
      const { s, lab, ca, take, idle, key } = x, rec = s.storage.rec;
      idle(1200);
      setRow(x, MENU, 1);
      ok(lab.get(MENU) === 1, `MODE_PIXSHIFT_SR_MENU ${lab.get(MENU)}`);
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
      ok(ca.card_images() === 0, `no picture on the card: ${ca.card_images()}`);
      if (handheld) {
        ok(JOB.test(stop ?? '') && iseq.includes('in ISEQ_MAIN 2') && !rec.composition, `ends at ISEQ's first pipeline job, not in REC: ${stop}, ${iseq}`);
        continue;
      }
      ok(ca.release === 8 && ca.takepic_replies === 8 && bytes.length === 8 && bytes.every((b) => b === '1,0'), `eight frames captured and answered, High Res Shot's byte 1 and the handheld one 0 at each: ${ca.release} releases, ${ca.takepic_replies} replies, ${bytes.join(' ')}`);
      ok(kinds.join() === '1:20,2:20,3:20,4:20,5:20,6:20,7:20,8:20' && iseq.length === 0, `the eight records are of kind 20, nothing for ISEQ: ${kinds}, ${iseq}`);
      ok(RAWJPEG.test(stop ?? '') && rec.images.length === 0, `ends at the application's request for a RAW + JPEG file: ${stop}`);
      ok(['S-RAWSCENE', 'S-RAWTHUMB', 'H-RECWB'].every((v) => x.pl.stand_ins_in_use().includes(v)), 'the stand-ins of the frames are listed');
    } catch (e) { checks++; bad.push(`${tag}: ${e.message.slice(0, 800)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

// MODE_QUALITY's JPEG values with High Res Shot on, and their sizes at 4:3 (X): the menu's 50M, 25M and the one between
const SIZES = { 30: [10368, 7776], 32: [8160, 6120], 34: [5760, 4320] };
export async function highResFile() {
  const bad = [];
  let checks = 0;
  const { rawFrame, pattern } = await import('../src/lab/rawframe.mjs'), { unpackRow } = await import('../src/dev/imgraw.mjs');
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs'), { openVolume } = await import('../refs/volume.mjs');
  const ids = settingNames(MODEL), MENU = ids.id('MODE_PIXSHIFT_SR_MENU'), QUALITY = ids.id('MODE_QUALITY');
  // [the mutant, the qualities of the session's shots]
  for (const [mutant, shots] of [[null, ON_LAB_MODEL ? [32, 34, 30] : [34, 30]], ['hirescomp-fail', [34]]]) {
    let x = null;
    const tag = `${MODEL}, a High Res Shot's file${mutant ? `, the mutant ${mutant}` : ''}`, ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    try {
      x = await open(mutant ? { x_mutant: mutant } : {});
      const { pl, s, lab, ca, idle, key } = x, rec = s.storage.rec, bus = lab.sim.m.devices.bus, vol = () => openVolume((lba, n) => s.storage.card.read(lba, n));
      const get = (at, n) => { const b = new Uint8Array(n); bus.read(at >>> 0, b); return b; }, same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
      idle(1200);
      setRow(x, MENU, 1);
      pl.run_input({ type: 'scene', change: { liveview: true } });
      idle(400);
      // S-RAWFRAME's pattern in the first and the last frame before the scene's, read back by its bus address
      const back = [], raw = rec.tripod_raw.bind(rec);
      rec.tripod_raw = (id, frame) => {
        if ([1, 8].includes(back.length + 1) && ca.takepic_merges === 0) {
          const G = rec.raw_geometry(), p = pattern(G), w = rawFrame(lab, { id }, G, p, bus), n = p.length / G.height;
          back.push([w.address, !w.outside && [0, G.height - 1].every((y) => same(get(w.address + y * n, n), p.subarray(y * n, (y + 1) * n)))]);
        } else back.push(null);
        return raw(id, frame);
      };
      const free = [], marks = [], status = [], onCard = (name) => { try { return vol().data(vol().find(name)).length; } catch { return null; } };
      lab.observe(A(0x50025095), (l, r) => {
        if (r.d0 >>> 0 === 0x040800F0) free.push([r.d1, onCard(`DCIM/100OMSYS/P101000${ca.images.length}.JPG`)]);
        if (r.d0 >>> 0 === 0x04020011) marks.push(r.d1);
      }, 'test: the module events');
      if (ON_LAB_MODEL) lab.observe(0x5054FEBE, (l, r) => status.push(lab.sim.u32((r.a2 + 208) >>> 0) & 0xFFFF), 'test: the composition returned');
      for (const [k, q] of shots.entries()) {
        setRow(x, QUALITY, q);
        const n0 = ca.card_images(), [w, h] = SIZES[q], t = `shot ${k + 1}, MODE_QUALITY ${lab.get(QUALITY)}`;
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
        // the composed frame against the first one, by the formula written out, in rows all over it
        const one = new Uint16Array(5360), two = new Uint16Array(10480), three = new Uint16Array(10480);
        let off = 0, light = 0;
        for (let Y = 0; Y < 7792; Y += 487) {
          unpackRow(get(want[0] + (2 * ((Y + 16) >> 2) + (Y & 1)) * 8576, 8576), one); unpackRow(get(J.to + Y * 16768, 16768), two); unpackRow(get(C.frame + Y * 16768, 16768), three);
          for (let X = 0; X < 10384; X++) { if (two[X] !== one[2 * ((X + 16) >> 2) + (X & 1)] || three[X] !== two[X]) off++; if (two[X] > 256) light++; }
        }
        ok(mutant ? light === 0 : off === 0 && light > 80000, `${t}: the composed frame is the first one's pixels: ${off} off, ${light} above the black level`);
        // the file: its size, and its picture the scene's at the capture, both as means of 16 x 12 cells
        const pic = decodeJpeg(vol().data(vol().find(file.path.slice(3).replaceAll('\\', '/')))), [Y] = pic.components, [sw, sh, rows] = s.picture_frame(ca.views.get(ca.images.at(-1).release));
        ok(pic.width === w && pic.height === h && ca.images.at(-1).size.join() === `${w},${h}`, `${t}: the file's picture is ${pic.width} x ${pic.height}`);
        const cell = (at, W, H, cx, cy) => { let v = 0; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) v += at(Math.floor((cx + (i + 0.5) / 20) * W / 16), Math.floor((cy + (j + 0.5) / 20) * H / 12)); return v / 400; };
        const cells = Array.from({ length: 192 }, (_, c) => [cell((i, j) => Y.samples[j * Y.width + i], w, h, c % 16, Math.floor(c / 16)), cell((i, j) => rows[j][2 * i], sw, sh, c % 16, Math.floor(c / 16))]);
        const far = Math.max(...cells.map(([a, b]) => Math.abs(a - b))), spread = Math.max(...cells.map(([, b]) => b)) - Math.min(...cells.map(([, b]) => b));
        ok(mutant ? far > 40 : far < 6 && spread > 60, `${t}: the picture against the scene's, 192 cells: at most ${far.toFixed(1)} apart, the scene's spread ${spread.toFixed(0)}`);
      }
      ok(back.length === 8 * shots.length && back.filter(Boolean).length === 2 && back[0][0] === 0xB8000000 && back[7][0] === 0xC5FF7400 && back[0][1] && back[7][1], `the pattern in the frames 1 and 8, first and last row, through the bus: ${JSON.stringify(back)}`);
      const used = pl.stand_ins_in_use(), names = ['S-HIRESCOMP', 'A-HIRESCOMP-1', 'S-DSPENG', 'A-DSPENG-1', 'H-DSPINIT', 'S-DSPLOAD', 'A-BUSWIN-1', 'S-RAWSCENE', 'A-RAWSCENE-1', 'S-JPEGENC'];
      ok(names.every((v) => used.includes(v)) && used.includes('A-HIRESCOMP-2') === (!ON_LAB_MODEL && !mutant), `the stand-ins in use: ${used.filter((v) => /HIRES|BUSWIN|RAWSCENE|JPEGENC|DSP/.test(v))}`);
      // (the bus alone: the CPU's view of the DRAM ends where the Bayer bank begins)
      const seen = [0xBFFFFFFC, 0xC0000000, 0xC5FF7400].map((a) => { try { lab.sim.read(a, 4); return true; } catch { return false; } });
      ok(seen.join() === 'true,false,false' && bus.span(0xC0000000, 0x7FF6000), `the CPU sees 0xBFFFFFFC and nothing from 0xC0000000 on: ${seen}`);
      const win = [0x98100058, 0x9810004C].map((a) => lab.sim.u32(a) >>> 0);
      ok(win.every((v) => v === 0x17161514) && bus.twin_stores >= 2 * shots.length, `the bus window is back where it was: ${win.map((v) => v.toString(16))}, ${bus.twin_stores} stores of its second word`);
      if (mutant) continue;
      // PLAY: the last file, decoded natively
      let stop = null;
      try { key('play', 'down', 100); key('play', 'up', 4000); } catch (e) { stop = e.message; }
      const d = ca.play_native.decodes.at(-1), [w, h] = SIZES[shots.at(-1)];
      ok(stop === null && s.status().gui_name.startsWith('SS_PLAY_SINGLE') && d?.width === w && d?.height === h, `PLAY opens the last: ${s.status().gui_name}, ${d?.width} x ${d?.height}, ${stop}`);
    } catch (e) { checks++; bad.push(`${tag}: ${e.stack.slice(0, 1200)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = { units: highResUnits, rules: highResRules, session: highResSession, tripod: highResTripod, file: highResFile };
  let bad = 0;
  for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) {
    if (!parts[k]) { console.error(`test_highres.mjs: ${k}: not units, rules, session, tripod or file`); process.exit(2); }
    const r = await parts[k]();
    console.log(`High Res Shot ${k} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
