#!/usr/bin/env node
// The handheld High Res Shot's merge and its file (docs/hle-gaps/4.3.md 4.3.104; src/lab/hireshand.mjs, src/lab/camapp.mjs
// hand_open, src/lab/rec.mjs hand_levels, composed_pass; the request and the walk are test_highres.mjs's):
//   handUnits     (no firmware) the four jobs' records as they are on the bodies (X), and what is refused; the merged
//                 frame against the mean and the nearest place written apart from the module; the order of a merge's steps
//   handRules     (the blocks of the 19 bodies) src/fw/facts-system.mjs handMerge: the jobs' four functions, the A53's
//                 request and EMS1's init on E143, E146 and E147, none on the others; controls on changed copies
//   handFile      (E143, E146, E147) the mode as the menu sets it (E143) or the REC key (the others), a JPEG quality, two
//                 shots in one session: one request each, twelve captures, twelve frames in the merge, the jobs 11 to 14
//                 twelve, four, one and one times; the merged frame the mean of the frames, each made another by the
//                 test; one .JPG of the size on the card, the take-free event once and after its record, and the picture
//                 the scene's; the second with the scene's hot pixels on, which its frames have none of (its first frame
//                 is the scene's as the test draws it, to the byte); PLAY opens the last. The controls: the mutant
//                 handcomp-lost, the frames 7 and 8 not in the merge; the mutant handcomp-fail, no merged frame and no
//                 picture, by name
//   handMoves     (E143, E146, E147, is_mcu native; docs/hle-gaps/4.7.md 4.7.73) the same shot with the BC driver
//                 native on S-ISMCU: the sensor's eleven moves on the wire (27) are the rows of the firmware's table
//                 (the rule handShifts), the words 81 and 82 are read after the last frame, no error is logged and one
//                 .JPG is written; the merge's request for the frame n has the sum of the table's rows up to it. The
//                 control: the mutant ismcu-no-step, a controller that reports no step: the sums are 0
//   handRun       (the same) under OM_EMU_REC_WB=run, which this mode takes too (4.3.121): its development's encode has a pair
//                 of masks that is not modelled, and the shot stops there by name with no file
//   handAlign     (the same) a frame moved by 8 lines and one of another scene (4.3.123): the A53's answer has
//                 the shift, and the other frame is left out of the merge
//   handStack     (the same) a focus stack of three between two such shots, and one before the first (4.3.123): each has its
//                 files, the image library's dispatch has the same hook after the stack as before it, the probe of
//                 --image-requests sees the stack's requests, and EMS1's init runs once and is named
//   node emu/test/test_hireshand.mjs [units|rules|file|moves|run|align|stack]
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { settingNames } from '../host/setnames.mjs';
import { packRow, unpackRow } from '../src/dev/imgraw.mjs';
import { notRun } from './testrun.mjs';

const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };
const FRAMES = 12, TO = 0x09FFEC00, LOST = 2;
// the three Bayer buffers of the frames, the first one's and the two the others take in turn, and the rows' bytes
const RAW = [0x08000000, 0x09FFEC00, 0x0BFFD800], ROW = { frame: 8576, merged: 13184 };
const SIZES = { 32: [8160, 6120], 34: [5760, 4320] };
const NO_MERGE = /High Res Shot: .*an ordinary frame is not written for it/;
const JOBS = {
  E143: { jobs: [[0x50426547, 0x50426567, 0xa5167680], [0x5042658e, 0x504265ae, 0xa518d280], [0x504265d5, 0x504265f5, 0xa5190680], [0x5042661c, 0x5042663c, 0xa51a1280]], ask: 0x50484f39, ems1: 0x501a6827 },
  E146: { jobs: [[0x50421f44, 0x50421f64, 0xa5169a80], [0x50421f8b, 0x50421fab, 0xa5195680], [0x50421fd2, 0x50421ff2, 0xa5198a80], [0x50422019, 0x50422039, 0xa51aa680]], ask: 0x504770e1, ems1: 0x501ab5ec },
  E147: { jobs: [[0x50430219, 0x50430239, 0xa5263a00], [0x50430260, 0x50430280, 0xa528f600], [0x504302a7, 0x504302c7, 0xa5292a00], [0x504302ee, 0x5043030e, 0xa52a4600]], ask: 0x504859d7, ems1: 0x501b35e0 } };
// the moves a body's stage makes in the handheld mode, one fewer than its frames (read by hand from the seven blocks),
// and what holds for the first eleven, the same on all: each is about a pixel, 9.9 thirds of a um, added up they reach
// twelve different places round the start, 36 at the farthest, and end at (10, -35)
const SHIFTS = { E134: 15, E139: 15, E143: 11, E144: 15, E146: 11, E147: 11, E148: 15 };
const stepsOk = (rows) => {
  const at = [[0, 0]];
  for (const [x, y] of rows.slice(0, 11)) at.push([at.at(-1)[0] + x, at.at(-1)[1] + y]);
  return rows.every(([x, y]) => Math.hypot(x, y) >= 10 && Math.hypot(x, y) < 11.2) && new Set(at.map(String)).size === 12
    && Math.max(...at.map(([x, y]) => Math.hypot(x, y))) < 36.5 && at.at(-1).join() === '10,-35';
};
// the merged frame's column (n 5208, 8160 of 8172) or line (3912, 6120 of 6132): the frame's place for it, written apart
// from the module: the group of four's middle, by the ratio of the two developed parts, the same site in its group
const place = (v, size, part, to, wide) => {
  const g = (Math.floor(v / 2) + 0.5 - (wide - to) / 4) * part / to + (size - part) / 4;
  return 2 * Math.min(size / 2 - 1, Math.max(0, Math.floor(g + 1e-9))) + v % 2;
};
const placeX = (x) => place(x, 5208, 5184, 8160, 8172), placeY = (y) => place(y, 3912, 3888, 6120, 6132);

export async function handUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  const { record11, record12, record13, record14, FrameSum, HandMerge, source, MERGED_BYTES } = await import('../src/lab/hireshand.mjs');
  // the records in play (X): job 11's first of E143 and of E146, the others' of E143
  const read = (words, at = 0x2000) => (a) => words[(a - at) / 4] ?? 0, with_ = (w, k, v) => w.map((x, i) => (i === k ? v : x));
  const R11 = [0x604c35a0, 0x62d3f150, 0x08000000, 0xc3ff8800, 0x844cda00, 0x7a4d3e00, 0x704da200, 0x664e0600, 0x614e3800, 0x5c4e6a00, 0x574e9c00, 0x524ece00, 0x14f00001, 0x0f481458, 0x290028c0, 0, 0, 0xa345cd80];
  const W11 = [0x604b63fc, 0x62db2060, 0x08000000, 0xc3ff8800, 0x7bffee00, 0x72005200, 0x6800b600, 0x5e011a00, 0x59014c00, 0x54017e00, 0x4f01b000, 0x4a01e200, 0x14f00001, 0x0f481458, 0x290028c0, 0, 0, 0, 0, 0, 0, 0, 0xa345ce80];
  const R12 = [0x604c38c5, 0x62d3f28c, 0x664e0600, 0, 0x524ece00, 0, 0x00effba0, 0x28c0, 0x2900, 0x28b0, 0x1e90];
  const R13 = [0x604c3974, 0x62d3f158, 0x7a4d3e00, 0x704da200, 0x664e0600, 0x00effba0, 0x844cda00, 0xf4500400, 0x18ff5600, 0xab0bd800, 0x28c0, 0x28ac, 0x1e8c, 0x28a0];
  const R14 = [0x604c3f29, 0x62d3f2f4, 0x844cda00, 0xf4500400, 0x18ff5600, TO, 0x28a0, 0x2890, 0x1e70, 0x2880, 0x1e60, 8240, 8172, 6132, 8160, 6120];
  const r11 = record11(read(R11), 0x2000), w11 = record11(read(W11), 0x2000, true), r12 = record12(read(R12), 0x2000), r13 = record13(read(R13), 0x2000), r14 = record14(read(R14), 0x2000);
  ok([r11, w11, r12, r13, r14].every((r) => !r.skip), `the records as they are: ${[r11, w11, r12, r13, r14].map((r) => r.skip)}`);
  ok(r11.from === 0x08000000 && r11.first === 1 && r11.sums[0] === 0x844cda00 && r11.counts[3] === 0x524ece00 && r11.answer === 0xa345cd80 && w11.answer === 0xa345ce80 && r14.to === TO, `their words: ${JSON.stringify([r11, r14])}`);
  ok(/is 0/.test(record11(read(W11), 0x2000).skip) && /is 0/.test(record11(read(R11), 0x2000, true).skip), 'control: the one body\'s record read as the other\'s has no answer');
  ok(/the sizes/.test(record11(read(with_(R11, 13, 0x0f481459)), 0x2000).skip) && /the word 2 at \+48/.test(record11(read(with_(R11, 12, 0x14f00002)), 0x2000).skip) && /is 0/.test(record11(read(with_(R11, 6, 0)), 0x2000).skip), 'job 11: another size, another first word, no sums: refused');
  ok(/the sizes/.test(record12(read(with_(R12, 7, 0x28a0)), 0x2000).skip) && /10432/.test(record13(read(R13), 0x2000, true).skip) && /the sizes/.test(record14(read(with_(R14, 12, 8176)), 0x2000).skip), 'jobs 12 to 14: other sizes refused');
  // the places, and three frames' merge
  ok([0, 1, 5, 6, 7, 1000, 4085, 8165, 8166, 8171].every((x) => source(x, 0) === placeX(x)) && [0, 5, 6, 3000, 6125, 6126, 6131].every((y) => source(y, 1) === placeY(y)) && source(6, 0) === 12 && source(8165, 0) === 5195 && source(6, 1) === 12 && source(6125, 1) === 3899,
    `the places of the merged frame's sites: ${[0, 6, 8165, 8171].map((x) => source(x, 0))}; ${[0, 6, 6125, 6131].map((y) => source(y, 1))}`);
  const px = (k, x, y) => (7 * x + 13 * y + k * (x % 5)) % 4096, S = new FrameSum(), line = new Uint16Array(5360), b = new Uint8Array(ROW.frame), out = new Uint16Array(8240), K = [0, 1, 6];
  for (const k of K) S.add((y) => { for (let x = 0; x < 5208; x++) line[x] = px(k, x, y); packRow(line, b); return b; });
  let rows = 0, off = 0, one = 0;
  S.merged((y, row) => {
    rows += 1;
    if (y % 613 && y < 6130) return;
    unpackRow(row, out);
    for (let x = 0; x < 8172; x++) {
      const v = K.map((k) => px(k, placeX(x), placeY(y)));
      if (out[x] !== Math.floor((v[0] + v[1] + v[2]) / 3 + 0.5)) off++;
      if (out[x] !== v[0]) one++;
    }
  });
  ok(rows === 6132 && row_bytes(MERGED_BYTES) && off === 0 && one > 10000, `the merged frame's ${rows} rows: the mean of three frames at each place, ${off} off; control: ${one} are not the first frame's`);
  ok(/no frame/.test(thrown(() => new FrameSum().merged(() => {})) ?? ''), 'no frame, no merge');
  // the steps' order: a step out of its turn is refused by name
  const mem = {}, asked = [], frame = new Uint8Array(ROW.frame * 3912), H = () => new HandMerge(7, { bus: { write: (a, x) => asked.push([a, x.length]), read: () => {}, span: () => true }, wide: false, u32: (a) => mem[a] ?? 0, write: () => {}, frame: () => frame, ran: () => {} });
  const put = (at, words) => words.forEach((v, i) => { mem[at + 4 * i] = v; });
  put(0x2000, R11); put(0x3000, R12); put(0x4000, R14); put(0x5000, [0x1000, 0, 0x10000, 0x5100580, 0x403cc, 0x200004, 0x400040, 0x360036, 0x100016, 0, 0x100016, 0xa345cd80]);
  const h = H();
  h.levels = { black: 256, white: 4095, wb: [264, 128, 128, 225] };
  ok(/develops the frame 1 after 0, of 0/.test(thrown(() => h.luma(1, { src: RAW[0], dst: 0x1000 }))), 'a development before a capture');
  h.releases.push(1);
  ok(/develops the frame 2/.test(thrown(() => h.luma(2, { src: RAW[0], dst: 0x1000 }))), 'the second before the first');
  h.luma(1, { src: RAW[0], dst: 0x1000 });
  ok(asked.length === 2 && asked[0][0] === RAW[0] && asked[1].join() === `${0x1000},${1408 * 972}`, `the frame is written to the run's source, its luma to its target: ${JSON.stringify(asked)}`);
  ok(/EMS1's run by blocks/.test(thrown(() => h.blocks(1, {}))), 'a comparison of the first frame with itself');
  ok(/job 11 .*the frame at/.test(thrown(() => h.asked(11, 0x2000))), 'job 11 before the A53\'s request');
  h.ask(0x5000, true);
  ok(/asked for the frame 1 after 1/.test(thrown(() => h.ask(0x5000, true))), 'the same frame asked twice');
  ok(/are not job 11's/.test(thrown(() => h.asked(12, 0x3000))) && /are not job 13's/.test(thrown(() => h.asked(14, 0x4000))), 'jobs 12 and 14 before their inputs');
  h.asked(11, 0x2000);
  ok(h.jobs[11].length === 1 && thrown(() => h.asked(12, 0x3000)) === null && /the word 1 at \+48 of the job 2/.test(thrown(() => h.asked(11, 0x2000))), 'then job 11 and job 12 go, and a second first frame does not');
  return { checks, bad };
}
const row_bytes = (n) => n === ROW.merged * 6132;

export async function handRules() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs'), path = await import('node:path');
  const { handMerge, handShifts } = await import('../src/fw/facts-system.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  let first = null;
  const show = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? (v >>> 0).toString(16) : v)), thrown = (f) => { try { return `none: ${show(f())}`; } catch (e) { return e.message; } };
  for (const m of Object.keys(MODELS)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`the handheld merge's rule on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), W = JOBS[m], F = handMerge(img), S = handShifts(img), n = SHIFTS[m];
    ok(n ? S?.length === n && stepsOk(S) && S.slice(0, 11).join(' ') === (first ??= S.slice(0, 11).join(' ')) : S === undefined, `${m}: the sensor's moves ${show(S)}, want ${n ?? 'none'}`);
    if (n) {
      const part = img.slice(), at = part.findIndex((v, i) => v === 0x1c && [0x40, 0xa0, n + 1, 0xc6].every((x, k) => part[i + 1 + k] === x) && part[i + 85] === 0x1c && part[i + 86] === 0xe0);
      part[at + 1] = 0x41;
      ok(at > 0 && handShifts(part) === undefined, `control: ${m} with another count there has no such moves`);
    }
    if (!W) { ok(F === undefined, `${m}: no such merge: ${show(F)}`); continue; }
    ok(show(F) === show({ jobs: Object.fromEntries(W.jobs.map(([at, load, program], i) => [11 + i, { at, load, program }])), ask: W.ask, ems1: W.ems1 }), `${m}: the jobs, the request and the init ${show(F)}`);
    if (m !== 'E143') continue;
    const off = (a) => a - 0x50000000, changed = img.slice(), twice = img.slice();
    changed[off(W.ask)] ^= 0xff;
    ok(/want all/.test(thrown(() => handMerge(changed))), `control: without the A53's request: ${thrown(() => handMerge(changed))}`);
    twice.set(img.subarray(off(W.jobs[0][0]), off(W.jobs[1][0])), off(0x50426400));
    ok(/2 places|two/.test(thrown(() => handMerge(twice))), `control: two functions of job 11: ${thrown(() => handMerge(twice))}`);
  }
  return { checks, bad };
}

async function open(extra = {}, more = {}) {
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
// a setting to its value v by its descriptor's own value row (test_highres.mjs setRow)
function setRow({ s, lab, ca, idle }, id, v) {
  const u32 = (a) => lab.sim.u32(a) >>> 0, d = lab.descriptor(id).address, size = u32(d + 12), row = size >>> 16, n = (size & 0xFFFF) / row;
  const k = Array.from({ length: n }, (_, j) => u32(u32(d + 8) + 4 * j)).indexOf(v), S = s.constructor, budget = S.SET_HOOKS;
  S.SET_HOOKS = 1000000;
  try { s.set_group(id, Array.from({ length: row / 4 }, (_, j) => u32(u32(d + 4) + row * k + 4 * j))); } finally { S.SET_HOOKS = budget; }
  ca.pump(); idle(500);
}
// the handheld mode: the setting, and the menu opened and closed, after which the application asks for command 18 (E143; X), or
// the REC key with High Res Shot on it (the default at P on E143 and E146; E147's REC follows the mode's next change, 4.3.50)
async function handheld(x, menu) {
  const { s, lab, ca, idle, key } = x, ids = settingNames(MODEL), MENU = ids.id('MODE_PIXSHIFT_SR_MENU'), SW2 = ids.id('MODE_CUSTOM_SW_2'), HIGHRES = ids.id('MODE_PIXSHIFT_SR');
  if (menu) { setRow(x, MENU, 2); for (let k = 0; k < 2; k++) { key('menu', 'down', 100); key('menu', 'up', 2000); } } else {
    if (lab.get(SW2) !== HIGHRES) {
      const { API_SET } = await import('../src/lab/menu.mjs');
      lab.call(API_SET, { d0: SW2, d1: HIGHRES }, null, null, 50000000);
      s.settle('test MODE_CUSTOM_SW_2');
      const at = s.status().mode_dial_positions.map((p) => p.name), dial = (name) => { s.switch_input('mode_dial', at.indexOf(name)); ca.pump(); idle(1500); };
      idle(300); dial('A'); dial('P');
    }
    key('rec', 'down', 100); key('rec', 'up', 1500);
  }
  return lab.get(MENU);
}

export async function handFile() {
  const bad = [];
  let checks = 0;
  const { sceneRaw } = await import('../src/lab/rawscene.mjs'), { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const QUALITY = settingNames(MODEL).id('MODE_QUALITY');
  for (const [mutant, shots] of [[null, [32, 34]], ['handcomp-lost', [34]], ['handcomp-fail', [34]]]) {
    let x = null;
    const tag = `${MODEL}, the handheld High Res Shot${mutant ? `, the mutant ${mutant}` : ''}`, ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    try {
      x = await open(mutant ? { x_mutant: mutant } : {});
      const { pl, s, lab, ca, take, idle, key } = x, rec = s.storage.rec, bus = lab.sim.m.devices.bus, vol = () => openVolume((lba, n) => s.storage.card.read(lba, n));
      const get = (at, n) => { const b = new Uint8Array(n); bus.read(at >>> 0, b); return b; };
      idle(1200);
      const set = await handheld(x, ON_LAB_MODEL && !mutant);
      ok(set === 2, `MODE_PIXSHIFT_SR_MENU ${set}`);
      pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
      idle(400);
      // the merges, and their frames, each made another: +9 a frame on forty lines, whose copies are kept
      const merges = [], opened = ca.hand_open.bind(ca), frame = rec.hand_frame.bind(rec), kept = [], drawn = [], LINES = [2000, 2040], row = new Uint16Array(5360), raw = new Uint16Array(8240);
      ca.hand_open = (id) => { const H = opened(id); merges.push(H); kept.length = 0; return H; };
      rec.hand_frame = (picture, levels, noise) => {
        const f = frame(picture, levels, noise), k = kept.length;
        if (!k) drawn.splice(0, 3, picture, levels, noise);
        for (let y = LINES[0]; y < LINES[1]; y++) {
          unpackRow(f.subarray(y * ROW.frame, (y + 1) * ROW.frame), row);
          for (let i = 0; i < 5208; i++) row[i] = Math.min(4095, row[i] + 9 * k + (i % 3) * (k & 1));
          packRow(row, f.subarray(y * ROW.frame, (y + 1) * ROW.frame));
        }
        kept.push(f);
        return f;
      };
      const free = [];
      lab.observe(A(0x50025095), (l, r) => { if (r.d0 >>> 0 === 0x040800F0) free.push([r.d1, ca.images.length]); }, 'test: the module events');
      for (const [k, q] of shots.entries()) {
        setRow(x, QUALITY, q);
        if (k) pl.run_input({ type: 'scene', change: { hot_pixels: true } });          // (none in a High Res Shot's frames; no stop)
        const n0 = ca.card_images(), r0 = take.requests.length, rel = ca.release, [w, h] = SIZES[q], t = `shot ${k + 1}, MODE_QUALITY ${lab.get(QUALITY)}`;
        let stop = null;
        free.length = 0;
        try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
        const H = merges[k], N = (j) => H?.jobs[j].length, lost = mutant === 'handcomp-lost', used = FRAMES - (lost ? LOST : 0);
        const asks = take.requests.slice(r0).filter((r) => r.dir === 'in' && r.task === 'TAKE_MAIN' && r.queue === 'TAKE_EXEC').map((r) => r.command).filter((c) => [11, 12, 18].includes(c));
        ok(asks.join() === '18' && merges.length === k + 1 && ca.release - rel === FRAMES && H.releases.length === FRAMES, `${t}: one request of command 18, twelve captures: ${asks}, ${ca.release - rel}`);
        ok(H.frames.map((f) => f.address).join() === Array.from({ length: FRAMES }, (_, i) => RAW[i ? 2 - i % 2 : 0]).join() && H.vectors === FRAMES - 1 && H.asks.length === FRAMES, `${t}: twelve frames, each but the first compared, each asked of the A53: ${H.frames.length}, ${H.vectors}, ${H.asks.length}`);
        ok(N(11) === used && N(12) === 4 && N(13) === 1 && N(14) === 1 && H.jobs[11].every((J) => J.channels.length === 3), `${t}: the DSP's jobs 11 to 14: ${[11, 12, 13, 14].map(N)}, job 11 on ${H.jobs[11][0]?.channels.length} channels`);
        if (mutant === 'handcomp-fail') {
          ok(H.merged === null && NO_MERGE.test(stop ?? '') && ca.card_images() === n0, `${t}: no merged frame, no picture, by name: ${stop}`);
          break;
        }
        const file = ca.images.at(-1)?.file, im = rec.images.at(-1);
        ok(stop === null && pl.phase === 'running' && ca.card_images() === n0 + 1 && /\.JPG$/.test(file?.path ?? ''), `${t}: one .JPG on the card, the session goes on: ${ca.card_images() - n0}, ${file?.path}, ${stop}`);
        if (stop !== null) break;
        ok(H.merged === TO && H.count === used && im.raw.address === TO && im.steps.run === 1 && im.encodes.length === 1 && im.results[0].prim.w === w && im.results[0].prim.h === h, `${t}: the merged frame of ${H.count} at its place, one development of it, ${w} x ${h}: ${JSON.stringify(im.steps)}`);
        ok(!!H.pass === !ON_LAB_MODEL && (!H.pass || (H.pass.from === TO && H.frame === H.pass.to && H.frame !== TO)), `${t}: the library's pass over it on E146 and E147 alone: ${JSON.stringify(H.pass)}`);
        ok(free.length === 1 && free[0][1] === k + 1, `${t}: the take-free event once, after the record: ${JSON.stringify(free)}`);
        // (a still scene's frames, off the lines the test changed: the sensor's noise is each one's own, A-SCENENOISE-1)
        const line = (f, y) => { const v = new Uint16Array(5360); unpackRow(f.subarray(y * ROW.frame, (y + 1) * ROW.frame), v); return v; }, lines = kept.map((f) => line(f, 1000));
        const own = lines.slice(1).map((v) => v.reduce((n, a, i) => n + (a !== lines[0][i]), 0) / 5208);
        ok(Math.min(...own) > 0.3 && new Set(lines.map((v) => v.join())).size === FRAMES, `${t}: each frame has its own noise: ${own.map((v) => (100 * v).toFixed(0))} percent of a line's sites are not the first frame's`);
        // the first frame but for those lines, drawn anew from what it was asked for with: the noise is the seed's, so the
        // sites are the same to the byte, and a hot pixel's gain of one step would show (A-HOTPIX-1: a High Res Shot has none)
        const bare = sceneRaw(drawn[0], rec.raw_geometry(), drawn[1], drawn[2]), part = (f, a, b) => Buffer.from(f.buffer, f.byteOffset + a * ROW.frame, (b - a) * ROW.frame), H0 = bare.length / ROW.frame;
        ok(part(kept[0], 0, LINES[0]).equals(part(bare, 0, LINES[0])) && part(kept[0], LINES[1], H0).equals(part(bare, LINES[1], H0)),
          `${t}: the first frame is not the scene's alone${k ? ' (hot pixels on)' : ''}`);
        // the merged frame, and the one developed, against the mean of the frames the test kept
        let off = 0, light = 0, first = 0;
        const rows = [6, 700, 1531, 3140, 3160, 3180, 4800, 6125];
        for (const y of rows) {
          const Y = placeY(y), from = kept.filter((_, i) => !lost || i < 6 || i > 5 + LOST).map((f) => { const v = new Uint16Array(5360); unpackRow(f.subarray(Y * ROW.frame, (Y + 1) * ROW.frame), v); return v; });
          for (const at of new Set([TO, H.frame])) {
            unpackRow(get(at + y * ROW.merged, ROW.merged), raw);
            for (let i = 0; i < 8172; i++) {
              const X = placeX(i), v = Math.floor(from.reduce((a, f) => a + f[X], 0) / used + 0.5);
              if (raw[i] !== v) off++;
              if (raw[i] !== from[0][X]) first++;
              if (v > 256) light++;
            }
          }
        }
        ok(off === 0 && light > 20000 && first > 20000 && rows.some((y) => placeY(y) >= LINES[0] && placeY(y) < LINES[1]), `${t}: the merged frame is the mean of ${used} frames: ${off} off, ${light} above the black level; control: ${first} are not the first frame's`);
        // the file's picture against the scene's, both as means of 16 x 12 cells, but for the lines the test changed
        const pic = decodeJpeg(vol().data(vol().find(file.path.slice(3).replaceAll('\\', '/')))), [Y] = pic.components, [sw, sh, scene] = s.picture_frame(ca.views.get(ca.images.at(-1).release));
        ok(pic.width === w && pic.height === h && ca.images.at(-1).size.join() === `${w},${h}` && file.pixels.join() === `${w},${h}`, `${t}: the file's picture is ${pic.width} x ${pic.height}`);
        const cell = (at, W, V, cx, cy) => { let v = 0; for (let j = 0; j < 20; j++) for (let i = 0; i < 20; i++) v += at(Math.floor((cx + (i + 0.5) / 20) * W / 16), Math.floor((cy + (j + 0.5) / 20) * V / 12)); return v / 400; };
        const cells = Array.from({ length: 192 }, (_, c) => c).filter((c) => Math.floor(c / 16) !== 6).map((c) => [cell((i, j) => Y.samples[j * Y.width + i], w, h, c % 16, Math.floor(c / 16)), cell((i, j) => scene[j][2 * i], sw, sh, c % 16, Math.floor(c / 16))]);
        const far = Math.max(...cells.map(([a, b]) => Math.abs(a - b))), spread = Math.max(...cells.map(([, b]) => b)) - Math.min(...cells.map(([, b]) => b));
        ok(far < 8 && spread > 60, `${t}: the picture against the scene's, ${cells.length} cells: at most ${far.toFixed(1)} apart, the scene's spread ${spread.toFixed(0)}`);
      }
      const used = pl.stand_ins_in_use(), names = ['S-HANDLUMA', 'H-EMS1INIT', 'A-HANDLUMA-1', 'S-HANDVEC', 'A-EMS1-5', 'S-HHHR', 'A-HHHR-1', 'S-HANDCOMP', 'A-HANDCOMP-1', 'S-EMS1', 'S-RECPREPRO', 'S-DSPENG', 'H-DSPINIT', 'S-DSPLOAD', 'H-ISEQ'];
      ok(names.every((v) => used.includes(v)) && used.includes('A-RAWNR-1') === (!ON_LAB_MODEL && mutant !== 'handcomp-fail') && !used.includes('S-HIRESCOMP') && !used.includes('A-HOTPIX-1'), `the stand-ins in use: missing ${names.filter((v) => !used.includes(v))}, ${used.filter((v) => /HIRES|HOTPIX/.test(v))}`);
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

// where the ISEQ tasks have put the sums into the merge's request for a frame (E143 0x50869036, a3 the
// request): `movhu (S,sp),dN; movhu dN,(O,a3); movhu (S + 2,sp),dN; movhu dN,(O + 2,a3)`, right behind the halfword at
// O - 2, the rest the stage could not correct; [the place behind it, O]
function sumsPlace(img) {
  const r = [];
  for (let o = 0; o + 14 < img.length; o++) {
    const n = img[o + 1] & 3, off = img[o + 5] | img[o + 6] << 8;
    if (img[o] === 0xf8 && (img[o + 1] & 0xfc) === 0xbc && img[o + 3] === 0xfa && img[o + 4] === (0x73 | n << 2) && img[o + 7] === 0xf8 && img[o + 8] === img[o + 1] && img[o + 9] === img[o + 2] + 2
      && img[o + 10] === 0xfa && img[o + 11] === img[o + 4] && (img[o + 12] | img[o + 13] << 8) === off + 2 && [10, 11, 12].some((k) => img[o - k] === 0xfa && (img[o - k + 1] & 0xf3) === 0x73 && (img[o - k + 2] | img[o - k + 3] << 8) === off - 2)) r.push([0x50000000 + o + 14, off]);
  }
  if (r.length !== 1) throw new Error(`the request's sums: ${r.length} places, want one`);
  return r[0];
}
export async function handMoves() {
  const bad = [];
  let checks = 0;
  const { handShifts } = await import('../src/fw/facts-system.mjs'), { isErrors } = await import('../src/lab/ismcu.mjs');
  const QUALITY = settingNames(MODEL).id('MODE_QUALITY');
  for (const mutant of [null, 'ismcu-no-step']) {
    let x = null;
    const tag = `${MODEL}, the handheld High Res Shot's moves${mutant ? `, the mutant ${mutant}` : ''}`, ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
    try {
      x = await open(mutant ? { x_mutant: mutant } : {}, { is_mcu: 'native' });
      const { pl, s, lab, ca, idle, key } = x, mcu = s.is_mcu.mcu, rows = handShifts(lab.image), [at, off] = sumsPlace(lab.image), sums = [];
      const s16 = (hex, k) => (parseInt(hex.substr(4 * k, 2), 16) | parseInt(hex.substr(4 * k + 2, 2), 16) << 8) << 16 >> 16, s8 = (hex) => parseInt(hex, 16) << 24 >> 24;
      lab.observe(at, (l, r) => { const b = l.sim.read((r.a3 + off) >>> 0, 4); sums.push([(b[0] | b[1] << 8) << 16 >> 16, (b[2] | b[3] << 8) << 16 >> 16].join()); }, 'test: the merge\'s sums');
      idle(1200);
      ok(await handheld(x, ON_LAB_MODEL) === 2, 'the mode is not on');
      pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
      idle(400);
      setRow(x, QUALITY, 34);
      const n0 = ca.card_images(), from = mcu.log.length, e0 = lab.kernel.errors.length;
      let stop = null;
      try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
      const log = mcu.log.slice(from), moves = log.filter((t) => t.command.startsWith('27')), last = log.filter((t) => t.command === '8348494a5152');
      ok(stop === null && ca.card_images() === n0 + 1 && pl.phase === 'running', `one .JPG and the session goes on: ${ca.card_images() - n0}, ${stop}`);
      ok(moves.map((t) => [s8(t.command.slice(2, 4)), s8(t.command.slice(4, 6))].join()).join(' ') === rows.join(' '), `the moves on the wire: ${moves.map((t) => t.command)}, not the table's ${rows.join(' ')}`);
      const errlog = isErrors(lab.kernel.errors.slice(e0).filter(([c]) => c >>> 24 === 0x2D));
      ok(last.length === 1 && !errlog.length, `the last frame's words by 83 once: ${last.length}; the driver's errors: ${errlog}; ${log.map((t) => t.command.slice(0, 2)).join(' ')}`);
      const step = (t, k) => [s16(t.reply, k), s16(t.reply, k + 1)].join(), told = [...moves.map((t) => step(t, 18)), ...last.map((t) => step(t, 3))].join(' ');
      ok(told === (mutant ? Array(FRAMES).fill('0,0') : ['0,0', ...rows]).join(' '), `the steps the controller reports: ${told}`);
      const want = Array.from({ length: FRAMES }, (_, n) => rows.slice(0, n).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]).join());
      ok(sums.join(' ') === (mutant ? want.map(() => '0,0') : want).join(' '), `the merge's sums of the ${FRAMES} frames: ${sums.join(' ')}, not ${want.join(' ')}`);
      const used = pl.stand_ins_in_use();
      ok(['S-ISMCU', 'A-ISMCU-1', 'A-ISMCU-2', 'S-HANDCOMP'].every((v) => used.includes(v)), `the stand-ins in use: ${used.filter((v) => /IS|HAND/.test(v))}`);
    } catch (e) { checks++; bad.push(`${tag}: ${e.stack.slice(0, 1200)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}
export async function handRun() {
  const bad = [], tag = `${MODEL}, the handheld High Res Shot under OM_EMU_REC_WB=run`, MASKS = [[0x004, 0x98380], [0x014, 0x1190101], [0x01c, 0x507]];
  let checks = 0, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
  try {
    x = await open({}, { rec_wb: 'run' });
    const { lab, ca, idle, key } = x, pipe = lab.sim.m.devices.imgpipe;
    idle(1200);
    ok(await handheld(x, false) === 2, 'the mode is on');
    setRow(x, settingNames(MODEL).id('MODE_QUALITY'), 34);
    let stop = null;
    try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
    ok(/om1\.imgpipe UNKNOWN write 0x99900008/.test(stop ?? '') && /the codec's encode: modelled for/.test(stop) && ca.card_images() === 0, `it stops by name at the codec's select, with no file: ${stop}`);
    ok(MASKS.every(([o, v]) => pipe.r(o) === v), `the masks A, B and C there: ${MASKS.map(([o]) => (pipe.r(o) >>> 0).toString(16))}`);
  } catch (e) { checks++; bad.push(`${tag}: ${e.stack.slice(0, 1200)}`); } finally { try { x?.pl.close_session(); } catch { /* the session has stopped */ } }
  return { checks, bad };
}

// the frames' places through EMS1's search and the A53's program (4.3.123): one frame moved down by 8 of the sensor's
// lines, one of another scene; what CPU 0 makes of the answers is its own. The other ten are the control
const MOVED = 5, OTHER = 9, DOWN = 8;
export async function handAlign() {
  const bad = [], tag = `${MODEL}, the handheld High Res Shot's alignment`;
  let checks = 0, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
  try {
    x = await open();
    const { pl, s, lab, ca, idle, key } = x, rec = s.storage.rec, frame = rec.hand_frame.bind(rec), opened = ca.hand_open.bind(ca);
    let H = null, n = 0;
    idle(1200);
    ok(await handheld(x, ON_LAB_MODEL) === 2, 'the mode is not on');
    pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
    idle(400);
    setRow(x, settingNames(MODEL).id('MODE_QUALITY'), 34);
    ca.hand_open = (id) => { H = opened(id); return H; };
    rec.hand_frame = (picture, levels, noise) => {
      const f = frame(picture, levels, noise);
      n += 1;
      if (n === MOVED) f.copyWithin(DOWN * ROW.frame, 0, f.length - DOWN * ROW.frame);
      // (squares of 32 sites, light or dark by a rule of their own; two sites are three bytes)
      if (n === OTHER) for (let y = 0; y < f.length / ROW.frame; y++) for (let c = 0; c < 162; c++) f.fill(Math.imul((y >> 5) * 163 + c + 1, 0x9e3779b1) >>> 30 ? 0x22 : 0x99, y * ROW.frame + 48 * c, y * ROW.frame + 48 * (c + 1));
      return f;
    };
    const n0 = ca.card_images();
    let stop = null;
    try { key('s1', 'down', 700); key('s2', 'down', 1500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
    const A = H?.answers ?? [], at = (n) => A[H.asks.indexOf(n)], still = A.filter((_, k) => k && H.asks[k] !== MOVED && H.asks[k] !== OTHER), show = (a) => Array.from(a ?? []).slice(0, 10).join(' ');
    ok(stop === null && ca.card_images() === n0 + 1 && A.length === FRAMES - 1, `one .JPG, ${FRAMES - 1} answers: ${ca.card_images() - n0}, ${A.length}, ${stop}`);
    ok(A[0]?.every((v) => v === 0) && still.length === FRAMES - 3 && still.every((a) => a[0] >= 1 && [a[1], a[5], a[9]].every((v) => Math.abs(v - 16384) < 40) && Math.abs(a[3]) <= 8 && Math.abs(a[6]) <= 8), `the frames that did not move: the unit matrix within half a site: ${still.map(show).join('; ')}`);
    const m = at(MOVED);
    ok(m?.[0] >= 1 && Math.abs(m[3]) <= 8 && Math.abs(m[6] + 16 * DOWN) <= 16, `the frame moved ${DOWN} lines down, to a line: ${show(m)}, want ${-16 * DOWN} at the seventh word`);
    ok(!H.asks.includes(OTHER) && H.vectors === FRAMES - 1 && H.jobs[11].length === FRAMES - 1 && H.count === FRAMES - 1, `the frame of another scene is not asked for and not in the merge: ${H?.asks}, ${H?.jobs[11].length} jobs 11, a merge of ${H?.count}`);
  } catch (e) { checks++; bad.push(`${tag}: ${e.stack.slice(0, 1200)}`); } finally { x?.pl.close_session(); }
  return { checks, bad };
}

// a focus stack between two such shots (4.3.123): its hook at the image library's dispatch stands where H-ISEQ's observer
// does, which has to be there again after it, and the probe of --image-requests, which the observer calls, sees its
// requests too; EMS1's init runs once for both, and is named after a stack alone
export async function handStack() {
  const bad = [], tag = `${MODEL}, the handheld High Res Shot and a focus stack`;
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); };
  const { handMerge, imageLibrary } = await import('../src/fw/facts-system.mjs'), { runtime } = await import('../src/lab/hle.mjs'), { API_SET } = await import('../src/lab/menu.mjs');
  const { watchRequests } = await import('../src/lab/imgwatch.mjs'), { stackScene } = await import('./test_focusbkt.mjs'), SC = await import('../src/lab/scene.mjs');
  for (const order of ['hand stack hand', 'stack hand']) {
    let x = null;
    try {
      x = await open();
      const { pl, s, lab, ca, idle, key } = x, rec = s.storage.rec, ids = settingNames(MODEL), at = runtime(imageLibrary(lab.image).dispatch), init = handMerge(lab.image).ems1, log = [], call = lab.call;
      const set = (name, v) => { lab.call(API_SET, { d0: ids.id(name), d1: v }, null, null, 50000000); s.settle(`test ${name}`); idle(300); };
      let inits = 0;
      lab.call = function (a, ...more) { if (a === init) inits += 1; return call.call(this, a, ...more); };
      idle(1200);
      pl.run_input({ type: 'scene', change: { liveview: true } });
      stackScene(SC, s.scene);
      idle(400);
      watchRequests(lab, log);
      const probe = lab.hooks.get(at);
      setRow(x, ids.id('MODE_QUALITY'), 34);
      for (const [k, what] of order.split(' ').entries()) {
        const t = `${order}, ${k + 1}`, n0 = ca.card_images(), had = lab.hooks.get(at), seen = log.length, stacks = rec.stacks.length;
        if (what === 'hand') { set('MODE_FOCUS_STACKING_ONOFF', 0); ok(await handheld(x, true) === 2, `${t}: the mode is not on`); } else {
          setRow(x, ids.id('MODE_PIXSHIFT_SR_MENU'), 0);
          set('MODE_FOCUS_STACKING_ONOFF', 1); set('MODE_FOCUS_STACKING_NUMBER', 3);
          for (let j = 0; j < 2; j++) { key('menu', 'down', 100); key('menu', 'up', 2000); }
        }
        let stop = null;
        try { key('s1', 'down', 700); key('s2', 'down', 2500); key('s2', 'up', 0); key('s1', 'up', 3000); } catch (e) { stop = e.message; }
        const S = rec.stacks.at(-1), files = ca.card_images() - n0;
        ok(stop === null && pl.phase === 'running' && files === (what === 'hand' ? 1 : 4), `${t}: ${files} files, ${stop}`);
        if (stop !== null) break;
        const now = lab.hooks.get(at);
        if (what === 'hand') { ok(/^H-ISEQ/.test(now?.[1] ?? ''), `${t}: the dispatch has the hook ${now?.[1]}`); continue; }
        ok(rec.stacks.length === stacks + 1 && !S.lost && now === had && (k > 0 || now === probe), `${t}: a merge, and the dispatch's hook is the one before it: ${now?.[1]}, was ${had?.[1]}`);
        ok(S.requests > 10 && log.length - seen + (log.dropped ?? 0) >= S.requests, `${t}: the probe saw ${log.length - seen} requests of the stack's ${S.requests}`);
        ok(inits === 1 && pl.stand_ins_in_use().includes('H-EMS1INIT') && rec.ran.has('H-EMS1INIT'), `${t}: EMS1's init ran ${inits} times, named ${pl.stand_ins_in_use().includes('H-EMS1INIT')}`);
      }
      ok(inits === 1, `${order}: EMS1's init ran ${inits} times, not once`);
    } catch (e) { checks++; bad.push(`${tag}, ${order}: ${e.stack.slice(0, 1200)}`); } finally { x?.pl.close_session(); }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const parts = { units: handUnits, rules: handRules, file: handFile, moves: handMoves, run: handRun, align: handAlign, stack: handStack };
  let bad = 0;
  for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts)) {
    if (!parts[k]) { console.error(`test_hireshand.mjs: ${k}: not units, rules, file, moves, run, align or stack`); process.exit(2); }
    const r = await parts[k]();
    console.log(`handheld High Res Shot ${k} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
