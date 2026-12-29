// The subject network as a pure module (src/dev/dmlnet.mjs) and --dml net and auto, which give its answer to MDET
// (src/lab/mdetnet.mjs; docs/hle-gaps/4.6.md 4.6.42).
//   dmlNetUnits     no firmware: each form of a stage with made-up weights against a plain convolution written here, the
//                   edge of the pool that keeps the size, the head on made-up curves with one box planted, the removal
//                   of doubles, one result for one input, the picture unit, the picture laid into MDET's frame, and what
//                   is refused; the controls: the taps transposed and a shift of one more give other maps
//   dmlNetSession   E143, E146, E147 (OM_EMU_MODEL) with --dml net and the user's own weights: a bird on grey is MDET's
//                   subject with body, eye and head where the drawing has them, its frame drawn, S1's focus on it; the
//                   dog's body before its eye; a race's two motorcycles in class 6; the bird at Movie; the control, the
//                   network of trains; the log played back gives the same records
//   dmlPhotoSession --dml auto: a picture of the user's own with a bird in it is found, the picture before the network
//                   lies where DISP_FRAME's transform puts it at each aspect; the controls: a grey wall gives nothing, a
//                   marked picture and the drawn scenes keep the scene's own subjects
//   node emu/test/test_dmlnet.mjs [--units | --net | --photo]
import { fileURLToPath } from 'node:url';
import { createHash as sha } from 'node:crypto';
import { MODEL } from '../src/fw/model.mjs';
import * as N from '../src/dev/dmlnet.mjs';
import * as SC from '../src/lab/scene.mjs';
import * as PH from '../src/lab/scenephoto.mjs';
import { laid } from '../src/lab/mdetnet.mjs';
import { frameDrawn, subjectDrawn } from './test_mdetmovie.mjs';

const J = JSON.stringify;
const tester = (tag = '') => { const t = { checks: 0, bad: [] }; t.ok = (c, what) => { t.checks += 1; if (!c) t.bad.push(`${tag}${what}`); }; return t; };
const thrown = (fn) => { try { fn(); } catch (e) { return e instanceof N.DmlNetError ? e.message : `${e}`; } return null; };
const random = (seed) => () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2 ** 32; };

// ---- made-up registers: a network of four stages with every form, and a head
const BASE = 0x10000000, LINEAR = 0x10000, LEAKY = 0x1999;
const FORMS = [   // [w, h, inputs, outputs, kernel, pool, shift, leaky]
  [8, 8, 3, 16, 3, 2, 25, true], [4, 4, 16, 32, 3, 1, 20, true], [4, 4, 32, 64, 3, 0, 20, true], [4, 4, 64, 320, 1, 0, 22, false]];
function network(seed = 7) {
  const rnd = random(seed), regs = new Map(), weights = [], reg = (o) => regs.get(o) ?? 0, item = new Int16Array(400000);
  let at = 0;
  FORMS.forEach(([w, h, ci, co, k, pool, shift, leaky], n) => {
    const set = (o, v) => regs.set(0x400 + 0x100 * n + o, v >>> 0), T = k * k, G = Math.ceil(ci / 16), groups = Math.ceil(co / 32), s = pool === 2 ? 2 : 1;
    const used = (o) => (n === 3 ? (o & 31) < 25 : true);
    set(0x00, n ? 0x01000001 : 0x01000000); set(0x08, n === 0 ? 0xffff : n === 3 ? 0x1ffffff : 0xffffffff); set(0x0c, groups << 16 | G);
    set(0x14, h / s << 16 | w / s); set(0x60, h << 16 | w); set(0x5c, G); set(0x94, k === 3 ? 0x10033 : 0x10011); set(0x84, [0, 1, 0x10001][pool]); set(0x98, shift);
    for (let i = 0; i < 8; i++) { const x = (i - 4) * 1000; set(0x9c + 8 * i, x & 0xffff); set(0xa0 + 8 * i, leaky && x < 0 ? LEAKY : LINEAR); }
    // the weights where the layout puts them, and once more as W[o][t][i] for the plain convolution
    const W = [], B = [];
    set(0x34, (BASE + 2 * at) / 16);
    for (let o = 0; o < co; o++) W.push(Array.from({ length: T }, (_, t) => Array.from({ length: ci }, (__, i) => {
      const v = Math.floor((rnd() - 0.5) * 60000);
      item[at + (((o >> 5) * G + (i >> 4)) * T + t) * 512 + (o & 31) * 16 + (i & 15)] = v;
      return used(o) ? v : 0;
    })));
    at += groups * G * T * 512;
    set(0x38, (BASE + 2 * at) / 16);
    for (let o = 0; o < co; o++) { const v = Math.floor((rnd() - 0.7) * 3000); item[at + o] = v; B.push(used(o) ? v : 0); }
    at += 32 * groups;
    weights.push({ w, h, ci, co, k, pool, shift, leaky, W, B });
  });
  regs.set(0x400 + 0x100 * FORMS.length, 0x202);
  return { regs, reg, item: item.subarray(0, at), weights };
}
// a stage as its definition reads, one value at a time; over: what a control changes
function plain({ w, h, ci, co, k, pool, shift, leaky, W, B }, map, { flip = false, more = 0, edge = false } = {}) {
  const conv = new Float64Array(w * h * co), r = k >> 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let o = 0; o < co; o++) {
    let sum = 0;
    for (let t = 0; t < k * k; t++) {
      const [dx, dy] = flip ? [Math.floor(t / k) - r, t % k - r] : [t % k - r, Math.floor(t / k) - r], X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      for (let i = 0; i < ci; i++) sum += map[(Y * w + X) * ci + i] * W[o][t][i];
    }
    const v = Math.max(-32768, Math.min(32767, Math.floor(sum / 2 ** (37 - shift - more)) + B[o]));
    conv[(y * w + x) * co + o] = leaky && v < 0 ? Math.floor(v * LEAKY / 65536) : v;
  }
  if (!pool) return conv;
  const s = pool === 2 ? 2 : 1, out = new Float64Array(w / s * (h / s) * co);
  for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) for (let o = 0; o < co; o++) {
    let m = -Infinity;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const X = s * x + dx, Y = s * y + dy;
      if (X < w && Y < h) m = Math.max(m, conv[(Y * w + X) * co + o]); else if (edge) m = Math.max(m, 0);   // (a control: zeros past the edge)
    }
    out[(y * (w / s) + x) * co + o] = m;
  }
  return out;
}
const sameMap = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// a head of 4 x 4 cells, 10 anchors, 20 classes over a 640 x 480 frame: curves of eight straight lines
function head(regs) {
  const set = (o, v) => regs.set(o, v >>> 0), sig = (x) => 1 / (1 + Math.exp(-x)), xs = [-6, -4, -2, -1, 0, 1, 2, 4];
  set(0x1100, 20); set(0x1110, 10); set(0x1114, 160 << 16 | 4); set(0x111c, 32); set(0x11c4, 480 << 16 | 640); set(0x1218, 0x0ccc0333); set(0x12bc, 0x12121212);
  const curve = (at, words, f, top) => xs.forEach((x, k) => {
    const x1 = xs[k + 1] ?? x + 4, y = k && Math.round(f(x) * top), slope = k && Math.round((f(x1) - f(x)) * top / ((x1 - x) * 1024) * 2 ** 18);   // (0 below the second)
    if (words === 2) { set(at + 8 * k, y << 16 | (x * 1024 & 0xffff)); set(at + 8 * k + 4, slope); } else { set(at + 12 * k, x * 1024); set(at + 12 * k + 4, y); set(at + 12 * k + 8, slope); }
  });
  curve(0x1120, 2, sig, 512); curve(0x121c, 2, sig, 4096); curve(0x1160, 3, Math.exp, 512); curve(0x125c, 3, Math.exp, 4096);
  for (let a = 0; a < 10; a++) { set(0x11c8 + 4 * a, (40 + 10 * a) * 512); set(0x11c8 + 4 * (10 + a), (30 + 10 * a) * 512); }
}

export function dmlNetUnits() {
  const { regs, reg, item, weights } = network(), t = tester(), { ok } = t, rnd = random(3);
  const picture = Float32Array.from({ length: 8 * 8 * 3 }, () => Math.floor(rnd() * 256)), stages = N.stagesOf(reg, item, BASE);
  ok(stages.length === FORMS.length, `the stages up to the end's: ${stages.length}`);
  let map = Float64Array.from(picture);
  weights.forEach((w, n) => {
    const got = N.forward([stages[n]], Float32Array.from(map)), want = plain(w, map), some = want.filter((v) => v !== 0).length;
    ok(sameMap(got, want) && some > want.length / 2, `stage ${n}, ${w.k} x ${w.k}, pool ${w.pool}: as the plain convolution (${got.length} values)`);
    if (w.k === 3) ok(!sameMap(got, plain(w, map, { flip: true })), `stage ${n}, control: the taps transposed`);
    ok(!sameMap(got, plain(w, map, { more: 1 })), `stage ${n}, control: a shift of 36`);
    if (w.pool === 1) {
      const zeros = plain(w, map, { edge: true });
      ok(!sameMap(got, zeros) && Array.from(got).some((v, i) => v < 0 && zeros[i] === 0 && Math.floor(i / w.co) % w.w === w.w - 1), 'the last column of the pool of stride 1 keeps its negatives; the control has zeros past the edge');
    }
    map = want;
  });
  const last = N.forward(stages, picture), digest = sha('sha256').update(Int32Array.from(last)).digest('hex').slice(0, 16);
  ok(sameMap(last, map) && digest === DIGEST, `the whole network: ${digest}, pinned ${DIGEST}`);

  // the head: one box planted in the cell (2, 1), anchor 3, class 7, twice as wide as the anchor and half as high
  head(regs);
  const planted = (over = {}) => {
    const m = new Float32Array(4 * 4 * 10 * 32).fill(-6000), at = ((1 * 4 + 2) * 10 + 3) * 32;
    m[at] = 0; m[at + 1] = 0; m[at + 2] = Math.round(Math.log(2) * 1024); m[at + 3] = -1024; m[at + 4] = 4096; m[at + 5 + 7] = 4000;
    for (const [k, v] of Object.entries(over)) m[at + Number(k)] = v;
    return m;
  };
  const [b, ...more] = N.boxesOf(reg, planted());
  ok(!more.length && b.cls === 7 && b.cx === 400 && b.cy === 180 && b.w === 140 && b.h === Math.round(60 * Math.round(Math.exp(-1) * 512) / 512) && b.score > 3900 && b.score <= 4096, `one planted box: ${J(b)}`);
  ok(!N.boxesOf(reg, planted({ 4: -2000 })).length && N.boxesOf(reg, planted({ 4: -1000 })).length === 1, 'a box under the threshold is none');
  // (another class as strong halves the share of both)
  ok(J(N.boxesOf(reg, planted({ 13: 4000 })).map((x) => [x.cls, x.score > 1900 && x.score < 2100])) === '[[7,true],[8,true]]', 'the classes share the score');
  const box = (cls, score, cx, w = 100) => ({ cls, score, cx, cy: 200, w, h: 100 });
  ok(J(N.thinned([box(0, 900, 200), box(0, 2000, 210), box(1, 1000, 200), box(0, 1500, 260), box(0, 800, 215)], 32).map((x) => [x.cls, x.score])) === '[[0,2000],[0,1500],[1,1000]]', 'doubles of a class go, the better stays; another class and one that overlaps less stay');
  ok(N.thinned(Array.from({ length: 40 }, (_, i) => box(2, 1000 + i, 10 * i, 4)), 32).length === 32, 'no more than the records a class has');

  // the picture unit: 4:2:2 through full-range BT.601, brought to the network's size
  const pic = new Map([[0x074, 8], [0x078, 4], [0x088, 0x100], [0x104, 8192], [0x10c, 4], [0x114, 8192], [0x11c, 2]]), pr = (o) => pic.get(o) ?? 0;
  const yc = new Uint8Array(2 * 8 * 4); for (let i = 0; i < yc.length; i += 4) yc.set([76, 85, 76, 255], i);
  const rgb = N.pictureOf(pr, yc);
  ok(rgb.length === 24 && [...rgb].every((v, i) => Math.abs(v - (i % 3 === 0 ? 254 : 0)) <= 1), `red stays red: ${[...rgb.slice(0, 3)]}`);
  // what is refused, by name
  const changed = (o, v, fn = () => N.stagesOf(reg, item, BASE)) => { const was = regs.get(o); regs.set(o, v); const why = thrown(fn); regs.set(o, was); return why; };
  const refused = [changed(0x500 + 0x94, 0x10055), changed(0x500 + 0x84, 3), changed(0x500 + 0x5c, 2), changed(0x500, 5), changed(0x500 + 0xa0, 0x2000), changed(0x500 + 0x14, 1),
    thrown(() => N.stagesOf(reg, item.subarray(0, 5000), BASE)), changed(0x1100, 0, () => N.boxesOf(reg, planted())), changed(0x1120, 0x7000, () => N.boxesOf(reg, planted()))];
  ok(refused.every((r) => /^--dml net: /.test(r ?? '')) && new Set(refused).size === refused.length, `forms that are not known are refused by name: ${J(refused)}`);
  ok(/^--dml net: the picture's gain/.test(thrown(() => N.pictureOf((o) => (o === 0x088 ? 0x180 : pr(o)), yc)) ?? '') && /^--dml net: a picture of/.test(thrown(() => N.pictureOf(pr, yc.subarray(4))) ?? ''), 'and a picture that does not fit');

  // the picture laid into MDET's frame: as it is, squeezed between bars, the movie's without them
  const lines = Array.from({ length: 480 }, (_, y) => Uint8Array.from({ length: 1280 }, (__, i) => (i & 1 ? 100 + (i >> 1 & 1) * 50 : (i >> 1) * 0.2 + y * 0.2))), whole = { from: 0, clip: [0, 640] };
  const same = laid([640, 480, lines], 480, 0, [{ ...whole, per: 1 / 640 }, { ...whole, per: 1 / 480 }]);
  ok(lines.every((l, y) => l.every((v, x) => same[1280 * y + x] === v)), 'a frame that fits is the picture itself');
  const bars = [{ ...whole, per: 1 / 640 }, { from: -60 / 360, per: 1 / 360, clip: [60, 420] }], still = laid([640, 480, lines], 480, 0, bars), movie = laid([640, 480, lines], 360, 60, bars);
  ok(still[1280 * 59] === 0 && still[1280 * 59 + 1] === 128 && still[1280 * 60 + 1] === 100 && still[1280 * 420] === 0 && Buffer.compare(Buffer.from(still.subarray(1280 * 60, 1280 * 420)), Buffer.from(movie)) === 0, 'a wide image has black bars in a still\'s frame, and a movie\'s frame is the image alone');
  return t;
}
const DIGEST = '2564e7fdb0d878c3';

// ---- with the firmware
const OFFERS = 13;                                  // a subject is reported at the 7th run that has it, a weak one at the 11th
const BIRD = 4, DOG = 5, TRAIN = 3, MOTOR = 1;
export async function camera(tag, args, fn) {
  const t = tester(tag);
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const DETECT = settingNames(MODEL).id('MODE_SUBJECT_DETECT');
  const env = () => ({ rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  const player = (more, e = env()) => new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, lv_frames: 'auto', debug_api: true, card: 'off', nvram: 'off', ...args, ...more }, e);
  let pl = null;
  try {
    pl = player({});
    pl.open_session();
    const s = pl.session, lab = s.lab, m = s.camapp.mdet;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 10e6)); };
    const go = (inp) => { pl.apply({ ...inp, seq: ++pl.input_seq, t_wall: pl.wall() }); if (pl.phase === 'error') throw pl.error; if (pl.input_error) throw new Error(pl.input_error); };
    const scene = (change) => { go({ type: 'scene', change }); idle(100); };
    const detect = (kind) => { go({ type: 'token', token: `SET:${DETECT}=${kind}` }); idle(100); };
    // up to n offers (at most 0.3 s of lab time each) from now until f, then two more for the display
    const offers = (n, f = () => false) => { const from = m.offers, end = lab.lab_time() + n * 300e6; while (!f() && m.offers - from < n && lab.lab_time() < end) idle(20); const k = m.offers - from; if (f()) idle(140); return k; };
    // the scene's own boxes in MDET's frame, for the comparison alone
    const places = (kind) => m.camapp.subject.frames(kind, s.scene_step().t);
    go({ type: 'key', id: 's1', action: 'down' }); idle(200); go({ type: 'key', id: 's1', action: 'up' }); idle(400);
    await fn({ ...t, t, pl, s, lab, m, idle, go, scene, detect, offers, places, player, env });
    t.ok(pl.phase === 'running', `the session runs on: ${pl.phase}`);
  } catch (e) { t.ok(false, String(e?.stack ?? e).slice(0, 1200)); }
  finally { try { pl?.close_session(); } catch { /* closed */ } }
  return t;
}
const middle = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];
const apart = (rec, box) => (box ? Math.max(...middle(box).map((v, k) => Math.abs(v - rec[k]))) : Infinity);

export const dmlNetSession = () => camera(`--dml net, ${MODEL}: `, { dml: 'net' }, ({ ok, pl, s, m, idle, go, scene, detect, offers, places, player, env }) => {
  const bird = { kind: 'bird', depth_m: 2.13, at: [0.5, 0.5] };
  scene({ liveview: true, preset: 'grey', subject: bird, focus_m: 2.13 });
  ok(m.net.runs === 0 && !pl.stand_ins_in_use().some((x) => /^A-DMLNET/.test(x)), 'detection off: the network does not run and its assumptions are not named');
  detect(BIRD);
  const got = () => m.subjects().find((x) => x.body[5] && x.parts[0][5] && x.parts.at(-1)[5]);
  const n = offers(OFFERS, got), r = got(), p = places(BIRD);
  ok(r && apart(r.body, p.boxes[0]) <= 25 && apart(r.parts[0], p.parts[0].eye) <= 5 && apart(r.parts.at(-1), p.parts[0].head) <= 8,
    `the bird's body, eye and head where the drawing has them, after ${n} offers: ${J(r ?? m.subjects())}, the scene's ${J([p.boxes, p.parts])}, the network's ${J(m.net.status())}`);
  const shown = subjectDrawn(s, m, idle), st = m.frames_status(), found = [m.boxes[0], ...st.boxes], left = () => Math.max(...found.map((b) => frameDrawn(s, b)));
  ok(st.frames + st.main >= 1 && shown >= 0.7, `its frame is on the display: ${J(st)}, the weakest edge ${shown}`);
  ok(m.net.runs >= 1 && m.net.runs <= 4 && m.net.reused > m.net.runs, `a scene that stands still is computed once: ${m.net.runs} runs, ${m.net.reused} reused`);
  ok(['S-DML', 'A-DML-1', 'A-DMLNET-1', 'A-DMLNET-2', 'A-DMLNET-3', 'A-DMLNET-4'].every((x) => pl.stand_ins_in_use().includes(x)), 'the network\'s assumptions are named');
  go({ type: 'key', id: 's1', action: 'down' }); idle(300);
  const af = [s.scene.af, s.scene.lens.focus_m, m.camapp.take.fcs_area() ? m.aim() : null];
  go({ type: 'key', id: 's1', action: 'up' }); idle(500);
  ok(af[0] === 'ok' && af[1] === 2.13, `S1 focuses on it: ${J(af)}`);
  // the control: the same picture before the network of trains
  detect(TRAIN);
  offers(OFFERS);
  ok(!m.subjects().length && !m.net.found.records.length && left() < 0.2, `the network of trains finds no train in the bird: ${J(m.net.status())}, ${J(m.subjects())}, the frame's edge ${left()}`);
  // a dog: its body first, and its eye, whose score is low, some runs later
  scene({ preset: 'grey' });
  detect(DOG);
  offers(3);
  const o0 = m.dml.runs;                            // (TAKE_MOV's own offers count too)
  go({ type: 'scene', change: { subject: { kind: 'dog', depth_m: 4.32, at: [0.5, 0.5] }, focus_m: 4.32 } });
  const at = (f) => { offers(OFFERS, f); return m.dml.runs - o0; }, body = at(() => m.subjects().some((x) => x.body[5])), eye = at(() => m.subjects().some((x) => x.parts[0][5])), d = m.subjects()[0], dp = places(DOG);
  ok(d && body >= 6 && eye > body + 2 && apart(d.parts.at(-1), dp.parts[0].head) <= 15 && apart(d.parts[0], dp.parts[0].eye) <= 6, `the dog's body after ${body} runs, its eye after ${eye}: ${J(d ?? null)}, the scene's ${J(dp.parts)}, the network's ${J(m.net.status().records)}`);
  // the race's two motorcycles, held still
  scene({ preset: 'race' });
  for (const index of [1, 2]) scene({ layer: { index, speed: 0 } });
  detect(MOTOR);
  offers(OFFERS, () => m.subjects().length >= 2);
  const six = m.net.found.records.filter((x) => x.cls === 6), rp = places(MOTOR);
  ok(six.length === 2 && rp.boxes.every((b) => six.some((x) => apart([x.cx, x.cy], b) <= 12)) && m.subjects().length === 2, `the race's two bodies in the class of motorcycles: ${J(m.net.found.records)}, the scene's ${J(rp.boxes)}, MDET's ${J(m.subjects())}`);
  // at Movie: the image without its bars, MDET's own way back (the network has the body less well there, its score under
  // half the still's; the head shows the place)
  scene({ preset: 'grey', subject: bird, focus_m: 2.13 });
  if (MODEL === 'E147') go({ type: 'switch', id: 'still_movie', value: 1 }); else go({ type: 'switch', id: 'mode_dial', value: s.status().mode_dial_positions.map((x) => x.name).indexOf('MOVIE') });
  idle(1500);
  detect(BIRD);                                     // (Movie has a setting of its own, OFF at first)
  offers(OFFERS, got); offers(3);
  const v = got(), vp = places(BIRD);
  ok(m.movie && m.rows === 360 && v && apart(v.body, vp.boxes[0]) <= 45 && apart(v.parts.at(-1), vp.parts[0].head) <= 8, `at Movie: ${m.rows} rows, ${J(v ?? m.subjects())}, the scene's ${J([vp.boxes, vp.parts])}, the network's ${J(m.net.status().records)}`);
  // the log played back
  go({ type: 'key', id: 's1', action: 'down' });     // (a replay ends at the last input)
  const log = J(pl.session_doc()), want = J([m.offers, m.net.found.records, m.subjects()]);
  const re = player({ replay: 'log.json' }, { ...env(), readReplay: () => log });
  let end = null;
  const close = re.close_session.bind(re);
  re.close_session = (...a) => { const mm = re.session?.camapp?.mdet; if (mm?.net?.found) end ??= J([mm.offers, mm.net.found.records, mm.subjects()]); return close(...a); };
  re.submit({ type: 'control', op: 'quit' });
  try { re.run(); } finally { close(); }
  ok(end === want, `the log played back has the same records: ${end}, the session's ${want}`);
});

// a drawing as a picture of the user's own: the scene's frame from a camera of the same angle, as RGB
export function pictureOfScene(change, w = 1200, h = 900) {
  const sc = SC.applySceneChange(SC.applySceneChange(SC.defaultScene(), { preset: 'grey' }), change), [, , rows] = SC.renderFrame(sc, w, h, 0, 1, 1), rgb = new Uint8Array(3 * w * h);
  rows.forEach((l, y) => { for (let x = 0; x < w; x++) { const c = l[2 * x], u = l[4 * (x >> 1) + 1] - 128, v = l[4 * (x >> 1) + 3] - 128; rgb.set([c + 1.402 * v, c - 0.344136 * u - 0.714136 * v, c + 1.772 * u].map((k) => Math.max(0, Math.min(255, Math.round(k)))), 3 * (y * w + x)); } });
  return PH.keepPhoto({ w, h, rgb });
}
export const dmlPhotoSession = () => camera(`--dml auto, ${MODEL}: `, { dml: 'auto' }, ({ ok, s, m, idle, go, scene, detect, offers, places }) => {
  const photo = (doc) => scene({ liveview: true, photo: doc, focus_m: 3 });
  photo(pictureOfScene({ subject: { kind: 'bird', depth_m: 2.13, at: [0.5, 0.5] }, focus_m: 2.13 }));
  detect(BIRD);
  const n = offers(OFFERS, () => m.subjects().length), got = m.subjects();
  ok(m.by_net && got.length >= 1 && got[0].body[5] === 1 && apart(got[0].body, [192, 126, 448, 354]) <= 40 && m.frames_status().frames + m.frames_status().main >= 1 && subjectDrawn(s, m, idle) >= 0.7, `the bird in the user's picture, after ${n} offers: ${J(got)}, ${J(m.net.status())}`);
  go({ type: 'key', id: 's1', action: 'down' }); idle(300);
  const af = [s.scene.af, s.scene.lens.focus_m];
  go({ type: 'key', id: 's1', action: 'up' }); idle(400);
  ok(J(af) === '["ok",3]', `S1 focuses on the picture: ${J(af)}`);
  // a mark is the user's word
  scene({ subject: { kind: 'bird', box: [0.1, 0.1, 0.3, 0.3] } });
  const runs = m.net.runs;
  offers(OFFERS);
  ok(!m.by_net && m.net.runs === runs && m.boxes.length === 1 && apart([...middle(m.boxes[0])], places(BIRD).boxes[0]) < 1, `a marked picture: the mark, and no run: ${J(m.boxes)}, ${m.net.runs} runs`);
  // the control: a wall
  const rgb = new Uint8Array(3 * 400 * 300).fill(118);
  photo(PH.keepPhoto({ w: 400, h: 300, rgb }));
  offers(OFFERS);
  ok(m.by_net && m.net.runs > runs && !m.net.found.records.length && !m.subjects().length, `a grey wall gives nothing: ${J(m.net.status())}`);
  // where the picture lies before the network: a white block on black, against the place DISP_FRAME's transform gives it
  const block = [0.3, 0.35, 0.6, 0.7], dark = new Uint8Array(3 * 1200 * 900);
  for (let y = 315; y < 630; y++) dark.fill(255, 3 * (y * 1200 + 360), 3 * (y * 1200 + 720));
  photo(PH.keepPhoto({ w: 1200, h: 900, rgb: dark }));
  const seen = [];
  for (const aspect of [1, 2, 3, 4, 9]) {
    go({ type: 'token', token: `SET:269=${aspect}` });
    offers(3); idle(100);
    const { yc } = m.net.picture, b = [640, 480, 0, 0], sub = m.camapp.subject, { height, place } = sub.placer();
    for (let y = 0; y < 480; y++) for (let x = 0; x < 640; x++) if (yc[2 * (640 * y + x)] > 100) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); }
    // (the picture fills the frame's width; the frame's height is its own share of it)
    const v = (f) => 0.5 + (f - 0.5) * 0.75 / height, want = place([block[0], v(block[1]), block[2], v(block[3])]);
    seen.push([aspect, m.frames_status().aspect, b, want, Math.max(...b.map((k, i) => Math.abs(k - want[i])))]);
  }
  ok(seen.every((x) => x[4] <= 2) && new Set(seen.map((x) => J(x[3]))).size >= 2, `the picture lies where the display's frames would: ${J(seen)}`);
  // and a drawn scene keeps its own subjects
  scene({ preset: 'grey', subject: { kind: 'bird', depth_m: 2.13, at: [0.5, 0.5] } });
  offers(2);
  ok(!m.by_net && m.boxes.length === 1, `a drawn scene: its own subject: ${J(m.boxes)}`);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = ['--units', '--net', '--photo'].find((x) => process.argv.includes(x)), all = { '--units': dmlNetUnits, '--net': dmlNetSession, '--photo': dmlPhotoSession };
  let failed = 0;
  for (const [k, fn] of Object.entries(all)) {
    if (only && only !== k) continue;
    const r = await fn();
    console.log(`the subject network, ${k.slice(2)}${k === '--units' ? '' : `, ${MODEL}`}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
