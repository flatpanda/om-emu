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
//                   seven 12s, eight frames are captured and answered, their records of kind 20, and REC_IMAGE composes
//                   them natively for the application's one request of Mode 4108 (rec.mjs highres_compose): the session
//                   ends by name at DSP job 8 with the eight frames, the composed frame and the work buffer, no picture
//                   on the card. The control: TAKE_MAIN's handheld byte (0x62a4b16d) set after its store ends at ISEQ's
//                   first pipeline job, as command 18's
//   highResRules    (the blocks of E143, E146 and E147) src/fw/facts.mjs iseqTasks, iseqFrames, imageLibrary and dspJob8:
//                   the init, the four tasks' id words, a frame's two functions, the library's dispatch and go and the DSP
//                   driver's function of job 8, the same code on each body, with controls on a changed copy; the board's
//                   hires_pool by the pool's construction
//   node emu/test/test_highres.mjs [units|rules|session|tripod]
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { FACTS } from '../src/fw/ports.mjs';
import { settingNames } from '../host/setnames.mjs';

const MERGE = /^High Res Shot: TAKE_MAIN hands a frame to the pixel-shift merge \(ISEQ_MAIN, queue 0x[0-9a-f]+, .*no picture is written/;
// the first pipeline job of the merge: the captured Bayer frame, whole, to a quarter of its picture's width and height
// (the tasks run while a reply of S-TAKEREQ settles, whose name then stands before the text)
const JOB = /(?:^|: )High Res Shot: ISEQ_PROC's image library request of kind 0 for the frame 1 of the pixel-shift merge is a development on the pipeline block \(masks A 0x000803d1, B 0x01101001, C 0x00000000; from 0x08000000, 5208 x 3912, to (0x[0-9a-f]{8}), 1296 x 972, format word 0x01000001\): .*no picture is written/;
// the composition's job (rec.mjs highres_compose): the DSP driver's function, the frames, where to and the work buffer
const JOB8 = /High Res Shot: REC's composition of the 8 frames 1, 2, 3, 4, 5, 6, 7, 8 \(Mode 4108, the image library's kind 6\) is DSP job 8 \((0x[0-9a-f]{8})\): the frames at ((?:0x[0-9a-f]{8}(?:, )?){8}) into (0x[0-9a-f]{8}), 5208 x 3912, the work buffer (0x[0-9a-f]{8}); .*an ordinary frame is not written for it/;
const JOB8_AT = { E143: ['0x504264ad', '0x17cefc00'], E146: ['0x50421eaa', '0x17d84000'], E147: ['0x5043017f', '0x26d2d000'] };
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
  return { checks, bad };
}

export async function highResRules() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs'), path = await import('node:path');
  const { taskStarts, iseqTasks, iseqFrames, imageLibrary, dspJob8 } = await import('../src/fw/facts.mjs');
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
    if (!fs.existsSync(file)) { console.log(`NOT RUN: High Res Shot's rules on ${m}: its main block is not unpacked`); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), taSt = m === 'E143' ? 0x5002C546 : PORTS[m][0x5002C546] ?? 0x5002C546, starts = taskStarts(img, taSt);
    const t = iseqTasks(img, starts), f = iseqFrames(img, ...entries), l = imageLibrary(img);
    ok(t.init === init && t.tasks.map((x) => x.name).join() === ISEQ.join() && t.tasks.map((x) => x.word).join() === words.join(), `${m}: the ISEQ tasks' init and starts ${hs(t)}`);
    ok(f.main_frame === frames[0] && f.proc_frame === frames[1], `${m}: a frame's functions ${hs(f)}`);
    ok(l.dispatch === lib[0] && l.go === lib[1] && l.kind_at === 16, `${m}: the image library's dispatch and go ${hs(l)}`);
    ok(h(dspJob8(img)) === JOB8_AT[m][0].slice(2), `${m}: the DSP driver's job 8 ${h(dspJob8(img))}`);
    const pool = (m === MODEL ? BOARD : MODELS[m].board)?.hires_pool, at = POOL[m] - 0x50000000, dv = new DataView(img.buffer, img.byteOffset + at, 12);
    if (pool) ok(dv.getUint16(0) === 0xfccc && dv.getUint16(6) === 0xfccd && dv.getUint32(2, true) === pool[0] && dv.getUint32(8, true) === pool[1] - pool[0], `${m}: the board's hires_pool ${hs(pool)}, the construction's ${h(dv.getUint32(2, true))} + ${h(dv.getUint32(8, true))}`);
    else ok(m === 'E143', `${m}: the board gives no hires_pool`);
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
      // the setting by its descriptor's own value row, as test_hdrshot.mjs sets MODE_BRACKET_HDR
      const u32 = (a) => lab.sim.u32(a) >>> 0, d = lab.descriptor(MENU).address, size = u32(d + 12), row = size >>> 16, n = (size & 0xFFFF) / row;
      const k = Array.from({ length: n }, (_, j) => u32(u32(d + 8) + 4 * j)).indexOf(1), S = s.constructor, budget = S.SET_HOOKS;
      S.SET_HOOKS = 1000000;
      try { s.set_group(MENU, Array.from({ length: row / 4 }, (_, j) => u32(u32(d + 4) + row * k + 4 * j))); } finally { S.SET_HOOKS = budget; }
      ca.pump(); idle(500);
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
      const j = JOB8.exec(stop ?? ''), src = j?.[2].split(', '), want = Array.from({ length: 8 }, (_, i) => `0x${(0xB8000000 + 0x1FFEC00 * i).toString(16)}`);
      ok(j, `ends at DSP job 8: ${stop}`);
      ok(j?.[1] === JOB8_AT[MODEL][0] && src.join() === want.join() && j[3] === '0x081bbc00' && j[4] === JOB8_AT[MODEL][1], `the function, the frames, where to and the work buffer: ${j?.slice(1).join(' ')}`);
      ok(rec.composition?.mode === 4108 && rec.composition.in_task && ['S-RECREQ', 'S-RAWTHUMB', 'H-RECWB'].every((v) => x.pl.stand_ins_in_use().includes(v)), `Mode 4108 in REC_IMAGE's own task, its stand-ins listed: ${rec.composition?.mode}, ${rec.composition?.in_task}`);
    } catch (e) { checks++; bad.push(`${tag}: ${e.message.slice(0, 800)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = { units: highResUnits, rules: highResRules, session: highResSession, tripod: highResTripod };
  let bad = 0;
  for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) {
    if (!parts[k]) { console.error(`test_highres.mjs: ${k}: not units, rules, session or tripod`); process.exit(2); }
    const r = await parts[k]();
    console.log(`High Res Shot ${k} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
