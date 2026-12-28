// CPU 3's face detector natively: its tasks, its engines' model and what the firmware does with a face
// (src/lab/face.mjs H-CPU3FACE, S-FACEDICT, S-TAKEFACE; src/dev/faceeng.mjs S-FACEENG; src/lab/sceneface.mjs;
// src/fw/facts.mjs faceTasks; docs/hle-gaps/4.6.md 4.6.30, 4.6.37):
//   faceUnits    (firmware-free) the two engines: what they refuse by name (a register or a width no driver uses, a
//                debugger's access, a start without the enable, during a run or with a result outside the DRAM), a run
//                of each with its records, its end after RUN_NS and its IRQ line until the status is cleared, a reset;
//                and the pages beside them left alone
//   personUnits  (firmware-free) the scene's person: where it stands, what is refused, the face and the eyes where the
//                pattern draws them, none out of the frame or behind something; the engines' source: no face of less
//                than a pixel
//   faceFacts    (the blocks) the rule's places on E143 against the literals read by hand, nothing on E146 and E147,
//                and its refusals on copies: no FACE_MAIN start, no boot step, a bind of another queue, a second
//                create, a second entry for an image; with none, no offer
//   CASES        (E143) one session each, --case NAME:
//     panel        the live control panel's face cell through every mode both ways and its OK screen: setting 241
//                  (MODE_FACE_SCAN) takes its five values, FACE_EXEC gets 1 when a mode comes on, 2 when it goes off
//                  and nothing between two modes; S1, S2 and a recording at Movie with a mode on
//     function     the function 241 on a button turns the last mode on and off, each mode as the panel left it, and S1
//                  and S2 work with it on
//     person       the live view with someone in it: nothing with the mode off; with it on a white frame on the face,
//                  at S1 a green one on the eye (a face too small for its eyes: on the face) and the lens on the
//                  person; the frame moves with the person and goes with them, with the mode and with a face out of the
//                  frame; S2 and a recording at Movie with a face there
//     nobody       (control, the mutant face-none) the engines find nobody: no frame, and S1 focuses on the AF point
//     noaim        (control, the mutant face-noaim) the frames are the same, but the lens goes to the AF point
//     shoot        S1, a recording and S2 with detection off: FACE_FD takes and answers 15, 10 and 9, S-TAKEREQ none of
//                  them, no image is given, and every frame equals that of the mutant's session, which is
//     no-tasks     (control, the mutant no-cpu3face) the same: S-TAKEREQ answers FACE_FD, and the panel's first step
//                  stops at FACE_EXEC, the queue no task reads
//     engine       the test's own call on core 3 of the engine's start (0x505202f0) with nothing set up is refused with
//                  the engine's name and the reason
//   faceBody     (E146, E147) no such task: nothing started or listed, and S1, S2 and a recording ask for none
//   node emu/test/test_face.mjs [--units] [--case NAME]      (OM_EMU_MODEL=E146 or E147: faceBody)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createMachine } from '../src/machine.mjs';
import { FaceEngines, FACE_ENGINES, RUN_NS } from '../src/dev/faceeng.mjs';
import { BUS } from '../src/core/mem.mjs';
import { FaceLab } from '../src/lab/face.mjs';
import * as SC from '../src/lab/scene.mjs';
import { DRAWN } from '../src/lab/scenesubjects.mjs';
import { faceTasks, taskStarts } from '../src/fw/facts.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { notRun } from './testrun.mjs';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { PORTS } from '../src/fw/ports.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const hex = (v) => '0x' + (v >>> 0).toString(16);

export function faceUnits() {
  const t = tester(), { ok } = t, m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), said = [];
  m.stderr = (x) => said.push(x);
  const intc = m.devices.intc, lines = new Map(), setLine = intc.setLine.bind(intc);
  intc.setLine = (irq, up) => { lines.set(irq, up); setLine(irq, up); };
  const u = new FaceEngines(m), P = 0xA3000200, [A, B] = FACE_ENGINES.map((e) => e.base);
  const fault = (code) => { m.dbgWrite(P, Uint8Array.from(code)); const r = m.getRegs(); r[9] = P; m.setRegs(r); try { m.step(); } catch { /* the stop */ } };
  const le = (a) => [0, 8, 16, 24].map((s) => (a >>> s) & 0xFF);
  ok(`${FACE_ENGINES.map((e) => `${hex(e.base)}/${e.irq}`)}` === '0x99600000/287,0x99a00000/286' && u.refused.length === 0, 'the engines and their IRQs, none reached for');
  const set = (n, ...rows) => rows.forEach(([off, v]) => u.write(n, FACE_ENGINES[n].base + off, v, 4, false)), get = (n, off) => u.read(n, FACE_ENGINES[n].base + off, 4, false);
  const threw = (n, ...rows) => { try { set(n, ...rows); return null; } catch (e) { return e === BUS ? said.at(-1) : e.message; } };
  // what is refused, by the CPU and by a debugger
  fault([0xFC, 0x81, ...le(A + 0x50)]);                                                        // mov d0,(0x99600050)
  fault([0xFC, 0xA4, ...le(B + 0x4024)]);                                                      // mov (0x99a04024),d0
  fault([0xFC, 0xAC, ...le(A + 8)]);                                                           // movhu (0x99600008),d0
  ok(u.refused.map((x) => `${x.write} ${hex(x.address)} ${x.size} ${hex(x.pc)}`).join() === `true 0x99600050 4 ${hex(P)},false 0x99a04024 4 ${hex(P)},false 0x99600008 2 ${hex(P)}`,
    `registers and a width no driver uses are refused: ${JSON.stringify(u.refused)}`);
  ok(/REFUSED write 0x99600050 .*the face detector's engine at 0x99600000, IRQ 287: not modelled/.test(said.join('\n')) && /REFUSED read 0x99a04024 .*engine at 0x99a00000, IRQ 286/.test(said.join('\n')),
    `each by name: ${said.join(' | ').slice(0, 400)}`);
  ok(/^the face detector's engine at 0x99a00000/.test(u.at(B + 0x4020) ?? '') && u.at(A + 0x5000) === null && u.at(0x98000000) === null, `an address's engine, for a stop's message: ${u.at(B + 0x4020)}`);
  let dbg = null;
  try { m.dbgRead(A + 0x50, 4); } catch (e) { dbg = e; }
  ok(dbg !== null && u.refused.length === 3 && (() => { try { u.write(0, A + 4, 1, 4, true); return false; } catch (e) { return e === BUS; } })() && !u.busy(), 'a debugger\'s access is refused too, and not listed');
  fault([0xFC, 0xA4, ...le(A + 0x5000)]);
  ok(u.refused.length === 3, 'the page after the engine is not its');
  // the runs, by the registers alone
  const words = (at, n) => { const b = new Uint8Array(4 * n); u.bus.read(at, b); return new Uint32Array(b.buffer); };
  const OUT = 0xA3800000, LIST = 0xA3801000, EYES = 0xA3802000, line = (n) => lines.get(FACE_ENGINES[n].irq) ?? false;
  ok(/a start writes 1 with the enable at 1/.test(threw(0, [4, 1]) ?? ''), 'a start without the enable is refused');
  ok(/its result at 0x80000000 is not in the DRAM/.test(threw(0, [0xC, 1], [4, 1]) ?? '') && !u.busy(), `a start with no result's address is refused: ${said.at(-1)}`);
  ok(/its result at 0xff000000 is not in the DRAM/.test(threw(0, [0x2C, 0xFF000000], [4, 1]) ?? ''), 'and one with its result outside the memory');
  const asked = [], source = { faces: (turn) => { asked.push(turn); return turn === 4 ? [{ x: 173, y: 251, size: 55, confidence: 9, roll: 3, pose: 1 }] : []; },
    eyes: (f) => { asked.push(f); return f.size === 55 ? { eyes: [[[1, 2], [3, 4]], [[5, 6], [7, 8]]], confidence: [999, 998], yaw: 7 } : null; } };
  u.bus.write(OUT, new Uint8Array(0x400).fill(0xEE));
  set(0, [0x2C, OUT], [0x4010, 3], [0x40C4, 4 << 8]);
  ok(get(0, 0x2C) === (OUT & 0x7FFFFFFF) >>> 0, `an address reads back without bit 31: ${hex(get(0, 0x2C))}`);
  set(0, [4, 1]);
  ok(u.busy() && u.e[0].runs === 1 && words(OUT, 2).join() === '0,0' && get(0, 8) === 0, 'a run with no source finds nobody, and has not ended yet');
  ok(/a start while a run is in progress/.test(threw(0, [4, 1]) ?? ''), 'a second start during it is refused');
  const T0 = u.clock.t;
  u.complete(T0 + RUN_NS - 1); const before = u.busy();
  u.complete(T0 + RUN_NS);
  ok(before && !u.busy() && get(0, 8) === 1 && line(0) && !line(1), `it ends after ${RUN_NS / 1e6} ms with the status ${get(0, 8)} and its IRQ`);
  set(0, [8, 3]);
  ok(get(0, 8) === 0 && !line(0), 'the status is cleared by writing it, and the IRQ with it');
  u.source = source;
  set(0, [4, 1]); u.complete(u.clock.t + RUN_NS);
  const w = words(OUT, 256), rec = 448 / 4;
  ok(w[0] === 0 && w[1] === 1 && w[rec] === (173 << 16 | 251) && w[rec + 1] === (9 << 25 | 55 << 16 | 1 << 9 | 3) && w[rec + 2] === 0 && w[32] === 0, `the face's record: ${[w[0], w[1], hex(w[rec]), hex(w[rec + 1]), w[rec + 2]]}`);
  set(0, [0, 1], [0, 0]);
  ok(get(0, 8) === 0 && !u.busy(), 'a reset takes the status back');
  set(0, [0xC, 1], [0x40C4, 1 << 8], [4, 1]); set(0, [0, 1], [0, 0]); u.complete(u.clock.t + RUN_NS);
  ok(get(0, 8) === 0 && words(OUT, 2)[1] === 0 && asked.join() === '4,1', `the turn is the source's to know (${asked}), and a reset ends a run`);
  set(0, [0x4010, 1], [0x40C4, 4 << 8], [4, 1]);
  ok(words(OUT, 2).join() === '0,0' && asked.length === 2, 'no face where only the other kind is looked for');
  asked.length = 0;
  u.bus.write(LIST, new Uint8Array(new Uint32Array([0, 0, 173 << 16 | 251, 55 << 16 | 3, 10 << 16 | 20, 30 << 16]).buffer));
  set(1, [0xC, 1], [0x14, LIST], [0x30, EYES], [0x4004, 1 << 8 | 2], [4, 1]); u.complete(u.clock.t + RUN_NS);
  const e = words(EYES, 128);
  ok(JSON.stringify(asked) === '[{"x":173,"y":251,"size":55,"roll":3},{"x":10,"y":20,"size":30,"roll":0}]', `the second engine asks for the faces of its list, the first to the last: ${JSON.stringify(asked)}`);
  ok([3, 4, 5, 6].map((k) => hex(e[k])).join() === '0x10002,0x30004,0x50006,0x70008' && e[35] === (999 << 16 | 998) && e[37] === 7 && e.subarray(64).every((v) => v === 0) && u.e[1].found === 1 && get(1, 8) === 1,
    `the eyes of the first and none of the second: ${[3, 4, 5, 6, 35, 37].map((k) => hex(e[k]))}`);
  return t;
}
// the scene's person (scenesubjects.mjs) at depth m, their face just under the frame's middle and x m beside it
const FACE = DRAWN.person.face, EYE_LINE = -0.76, someone = (depth_m, x_m = -0.4) => ({ kind: 'person', depth_m, x_m, y_m: EYE_LINE });
const PERSON = (depth, x = -0.4) => `scene:subject=person,subject.depth_m=${depth},subject.x_m=${x},subject.y_m=${EYE_LINE}`;
export function personUnits() {
  const t = tester(), { ok } = t, scene = (...changes) => changes.reduce((s, c) => SC.applySceneChange(s, c), SC.defaultScene());
  const none = scene({ preset: 'chart' }), at = (s, t_s = 0) => SC.facesAt(s, t_s), add = (...subjects) => scene({ preset: 'chart' }, ...subjects.map((subject) => ({ subject })));
  const one = add(someone(1.6)), [f] = at(one);
  ok(at(none).length === 0 && at(one).length === 1 && f.depth_m === 1.6 && at(add({ kind: 'dog' })).length === 0, `nobody at first, then one person in front of the chart, and no face of a dog: ${JSON.stringify(f)}`);
  // the drawing has skin at the face's middle and the eye's white or iris at the middle of either eye's two points
  const px = new Float64Array(4), color = (X, Y) => { SC.PATTERNS.person(X, Y, px); return [...px]; };
  const skin = color(...FACE.middle), eyes = FACE.eyes.map(([a, b]) => color((a[0] + b[0]) / 2, a[1])), beside = color(0.2, FACE.middle[1]);
  ok(skin[3] === 1 && skin[0] > skin[2] && eyes.every((c) => c[3] === 1 && c[0] < 0.1) && beside[3] === 0 && FACE.eyes[0][0][0] < FACE.eyes[1][0][0], `the drawing's face and eyes: ${JSON.stringify([skin, eyes, beside])}`);
  ok(f.eyes.every(([a, b]) => Math.abs((a[0] + b[0]) / 2 - f.middle[0]) < f.size[0] / 2 && a[1] < f.middle[1]) && f.middle[0] < 0.5 && Math.abs(f.size[0] / f.size[1] - 2 / 3) < 1e-9, `the face in the frame, its eyes in it: ${JSON.stringify(f)}`);
  const far = at(add(someone(2.5)))[0], right = at(add(someone(1.6, 0.4)))[0];
  ok(Math.abs(far.size[0] / f.size[0] - 1.6 / 2.5) < 1e-9 && Math.abs(right.middle[0] - (1 - f.middle[0])) < 1e-9, `farther away it is smaller, and x_m moves it: ${far.size[0]}, ${right.middle[0]}`);
  // `at` is the person's middle where all of them fits into the frame, else the face's
  const whole = SC.subjectsAt(add({ kind: 'person', at: [0.4, 0.5] }), 0, 0.75)[0], tall = SC.facesAt(add({ kind: 'person', depth_m: 1, at: [0.4, 0.45] }), 0, 0.75)[0];
  ok(Math.abs(tall.middle[0] - 0.4) < 1e-3 && Math.abs(tall.middle[1] - 0.45) < 1e-3 && Math.abs((whole.box[1] + whole.box[3]) / 2 - 0.5) < 1e-3 && whole.face.middle[1] < 0.4, `subject.at: ${JSON.stringify([tall.middle, whole.box, whole.face.middle])}`);
  // walking to the left or the right the face goes with them, as far as they go
  const [w0, w1, l0, l1] = [[0.5, 0], [0.5, 1], [-0.5, 0], [-0.5, 1]].map(([speed, t_s]) => at(add({ ...someone(2.5, 0), speed }), t_s)[0].middle[0]);
  ok(w0 === 0.5 && l0 === 0.5 && w1 > 0.7 && Math.abs(w1 + l1 - 1) < 1e-9, `someone walking: ${[w0, w1, l0, l1]}`);
  ok(at(add(someone(1.6, -5))).length === 0, 'none out of the frame');
  const board = { ...one, layers: [...one.layers, { name: 'board', depth_m: 1, speed: 0, x_m: 0, pattern: 'grey' }] }, behind = add(someone(1.6, 0), someone(1, 0)), [sub] = SC.subjectsAt(board);
  ok(at(board).length === 0 && sub.subject === 'humans' && !sub.face && Object.keys(sub.parts).length === 0, 'none behind something nearer: a body without a face');
  ok(at(behind).map((x) => x.depth_m).join() === '1' && at(add(someone(1, 0), someone(1.6, 0))).map((x) => x.depth_m).join() === '1', 'of two people one behind the other the nearer one\'s, whoever was added first');
  ok(Object.keys(SC.subjectsAt(one)[0].parts).join() === 'face,eye_1,eye_2' && JSON.stringify(SC.subjectsAt(one)[0].face) === JSON.stringify(f), 'the same face is the subject detection\'s part, with the two eyes');
  // what S-FACEENG is given: whole pixels of the 640 x 480 frame, a face of less than one left out
  const sees = (depth_m) => {
    const s = add(someone(depth_m, 0)), x = Object.assign(Object.create(FaceLab.prototype), { c3: { s: { scene: { ...s, layers: s.layers.filter((l) => l.pattern === 'person') }, scene_step: () => ({ t: 0 }) } }, seen: [] });
    x.see(0.75, (b) => b.map((v, k) => Math.floor(v * [640, 480][k & 1])));
    return x.faces(0).map((q) => q.size);
  };
  ok(sees(1.6).length === 1 && sees(1.6)[0] > 50 && sees(10)[0] > 5 && sees(10000).length === 0, `a person at 1.6 m, 10 m and 10 km: ${JSON.stringify([1.6, 10, 10000].map(sees))}`);
  // the detector's frame of 640 x 480 pixels: a face less than a pixel wide in it is not given to the engine, which has
  // no record for one
  const seen = (depth) => { const lab = { c3: { s: { scene: add(someone(depth, 0)), scene_step: () => ({ t: 0 }) } } }; FaceLab.prototype.see.call(lab, 0.75, (b) => b.map((v, i) => Math.round(v * (i & 1 ? 480 : 640)))); return lab.seen; };
  const sizes = [1.6, 40, 1000, 10000].map((depth) => seen(depth).map((x) => x.size));
  ok(sizes[0][0] > 50 && sizes[1][0] >= 1 && sizes[2].length === 0 && sizes[3].length === 0, `the face in the detector's frame at 1.6, 40, 1000 and 10000 m: ${JSON.stringify(sizes)}`);
  ok(JSON.stringify(scene({ preset: 'chart' }, { subject: someone(1.6) }, { subject: null })) === JSON.stringify(none), 'subject=none takes them away');
  return t;
}

const E143_FACE = { fd: { site: 0x501E9685, word: 0x600436B2 }, main: { site: 0x501E96A7, word: 0x600436B4 }, init: 0x505171AE, call: 0x5002427B, loads: [0x505171D3, 0x505171FA],
  queues: { exec: 0x600436F0, fd: 0x600436F2, flag: 0x600436DA }, offer: { entry: 0x5052183D, mode: 0xA32F3E06 } };
export function faceFacts() {
  const t = tester(), { ok } = t, TA_ST = 0x5002C546;
  for (const m of ['E143', 'E146', 'E147']) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`the face tasks' rule on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), starts = taskStarts(img, m === 'E143' ? TA_ST : PORTS[m][TA_ST] ?? TA_ST), got = faceTasks(img, starts);
    if (m !== 'E143') { ok(got === null && !starts.some((x) => /FACE/.test(x.name ?? '')) && starts.length > 50, `${m}: no face task among its ${starts.length} starts: ${JSON.stringify(got)}`); continue; }
    ok(JSON.stringify(got) === JSON.stringify(E143_FACE), `E143: the rule's places ${JSON.stringify(got, (k, v) => (typeof v === 'number' ? hex(v) : v))}`);
    const threw = (st, change) => { const c = change ? img.slice() : img; change?.(c); try { faceTasks(c, st); return null; } catch (e) { return e.message; } };
    const noMain = starts.filter((x) => x.name !== 'TSK_FACE_MAIN');
    ok(/the starts of TSK_FACE_MAIN: 0 of them/.test(threw(noMain) ?? ''), `control: FACE_FD's start without FACE_MAIN's is refused: ${threw(noMain)}`);
    ok(faceTasks(img, starts.filter((x) => !/^TSK_FACE_(FD|MAIN)$/.test(x.name))) === null, 'control: with neither start there is nothing to run');
    const O = (a) => a - 0x50000000, noInit = threw(starts, (c) => { c[O(E143_FACE.init) + 2] ^= 1; }), other = threw(starts, (c) => { c[O(0x50524E30) + 2] ^= 2; });
    ok(/the dictionary steps: 0 of them/.test(noInit ?? ''), `control: a changed boot step is refused: ${noInit}`);
    ok(/binds the queue at 0x600436f0, not FACE_FD's/.test(other ?? ''), `control: a bind of another queue is refused: ${other}`);
    const two = threw(starts, (c) => c.copyWithin(O(0x50510C00), O(0x5052489F), O(0x5052489F) + 13));
    ok(/the creates of the queue FACE_EXEC: 2 of them/.test(two ?? ''), `control: a second create of the queue is refused: ${two}`);
    const twice = threw(starts, (c) => c.copyWithin(O(0x50510C00), O(E143_FACE.offer.entry), O(E143_FACE.offer.entry) + 31));
    ok(/the entries of a live-view image: 2 of them/.test(twice ?? ''), `control: a second entry for an image is refused: ${twice}`);
    const other2 = img.slice(); other2[O(E143_FACE.offer.entry) + 9] ^= 2;
    ok(faceTasks(other2, starts).offer === null, 'control: an entry that opens another way is none');
  }
  return t;
}

// ---- the sessions ----
const FACE_SCAN = 241, BUTTON = 571, QUEUES = new Set([0x3001, 0x3002]);
async function open(mutant = null) {
  process.env.OM_EMU_CARD = 'off';
  if (mutant) { const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs'); PLAYER_PARSER.x_mutant = mutant; }
  const { openSession } = await import('../host/session.mjs');
  const x = await openSession({ onRecord: () => {} });
  let at = 0;
  const s = () => x.player.session;
  return {
    x, s,
    // one token: {ok, stop, asks: the face requests it made, frame: the picture shown after it}
    step(token) {
      const r = x.step(token), rq = s()?.camapp?.take?.requests ?? [], asks = [];
      for (; at < rq.length; at++) if (rq[at].dir === 'out' && QUEUES.has(rq[at].queue)) asks.push(rq[at]);
      const w = r.ok ? s().frame()[2] : null;
      return { ok: r.ok, stop: r.ok ? null : String(r.error?.message ?? r.error), gui: JSON.stringify(r.gui ?? null), asks: asks.map((q) => `${q.task}>${q.name}:${q.command}`), requests: asks,
        frame: w && createHash('sha256').update(Uint32Array.from(w)).digest('hex').slice(0, 16) };
    },
    mode: () => x.step(`setting:${FACE_SCAN}`).setting?.value,
    must(token) { const r = this.step(token); if (!r.ok) throw new Error(`${token}: ${r.stop}`); return r; },
    close() { try { x.close(); } catch { /* closed */ } },
  };
}
const quiet = (S, ok) => {
  const c3 = S.s().cpu3;
  ok(c3.face.engines.refused.length === 0 && c3.errlogs.length === 0 && c3.problem() === null, `no access of an engine, no error log and no stop on core 3: ${JSON.stringify([c3.face.engines.refused, c3.errlogs, c3.problem()])}`);
};
// the pixels of a colour in the picture shown, in a box of the detector's frame {x, y, half its side} (the live view's
// 800 x 600 of the panel's 900, from x 50) or outside it
// (the composite's words are Cr << 16 | Cb << 8 | Y)
const GREEN = (y, cb, cr) => y > 120 && y < 190 && cb < 90 && cr < 90, WHITE = (y, cb, cr) => y > 245 && Math.abs(cb - 128) < 6 && Math.abs(cr - 128) < 6;
function marks(S, color, { x, y, half }, out = false) {
  const [w, h, px] = S.s().frame(), to = ([a, b]) => [50 + a * 1.25, b * 1.25];
  const [x0, y0] = to([x - half, y - half]), [x1, y1] = to([x + half, y + half]);
  let sum = 0;
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) {
    const p = px[v * w + u];
    if ((u >= x0 && u <= x1 && v >= y0 && v <= y1) !== out && color(p & 0xFF, p >>> 8 & 0xFF, p >>> 16 & 0xFF)) sum += 1;
  }
  return sum;
}
const lens = (S) => +S.s().scene.lens.focus_m.toFixed(3);
// S1 held and let go: what it was given, where its green frame is, the lens after it
function half(S, spot) {
  S.must('s1:down'); S.must('wait:80');
  const f = S.s().cpu3.face, r = { aim: f.aim()?.what ?? null, status: S.s().camapp.take.fcs_results.at(-1)?.status, at: marks(S, GREEN, spot), lens: lens(S) };
  S.must('s1:up'); S.must('wait:300');
  return r;
}
// a recording at the mode dial's Movie (at P, REC is High Res Shot on E143 and E146; E147, whose dial has no Movie,
// records at P) and the dial back: each token's record, whether it ran between the two REC and no longer after them,
// the .MOV files it made, and from its first second the face mode, the images given and the faces found
function recording(S) {
  const s = S.s(), ca = s.camapp, face = s.cpu3.face, dial = s.status().mode_dial, movie = s.status().mode_dial_positions.findIndex((p) => p.name === 'MOVIE');
  // S-RELSEQ's recording time, or S-MOVFRAMES counting (control camapp 3)
  const rolling = () => ca.status().recording_s !== null || (ca.movframes != null && ca.movframes.stopped === null);
  const files = () => s.storage.files.filter((f) => f.path.endsWith('.MOV')).length, n = files(), steps = [];
  const go = (...tokens) => { for (const k of tokens) steps.push(S.must(k)); };
  if (movie >= 0) go(`switch:mode_dial=${movie}`, 'wait:2500');
  const before = rolling();
  go('rec');
  const n0 = face.offers;
  go('wait:1000');
  const on = rolling(), offers = face.offers - n0, faces = face.seen.length, mode = S.mode();
  go('rec', 'wait:1500');
  const r = { ran: !before && on && !rolling(), files: files() - n, mode, offers, faces };
  if (movie >= 0) go(`switch:mode_dial=${dial}`, 'wait:2500');
  return { ...r, steps };
}
const CENTRE = { x: 320, y: 240, half: 12 }, CHART = 3;       // the chart's distance (the lens starts at 8 m)
// TAKE's requests to FACE_FD of an S2's take, S1's first: 15 with detection off, 16 with a mode on
const SHOT = (n) => [`TAKE_MAIN>FACE_FD:${n}`, `TAKE_MAIN>FACE_FD:${n}`, 'TAKE_FOCUS>FACE_FD:10', 'TAKE_FOCUS>FACE_FD:9'];
const PANEL = ['wait:1500', 's1', 'wait:800', 'ok', 'right', 'down'];
const CASES = {
  async panel(S, ok) {
    for (const k of PANEL) S.must(k);
    const seen = [], asks = [];
    ok(S.mode() === 0, `face detection is off at the start: ${S.mode()}`);
    for (const k of ['+1', '+1', '+1', '+1', '+1', '-1', '-1', '-1', '-1', '-1']) { asks.push(S.must(`main_dial:${k}`).asks.join()); S.must('wait:300'); seen.push(S.mode()); }
    ok(seen.join() === '2,4,3,1,0,1,3,4,2,0', `the dial takes the cell through its five modes both ways: ${seen}`);
    const on = 'TAKE_FUNC>FACE_EXEC:1', off = 'TAKE_FUNC>FACE_EXEC:2';
    ok(JSON.stringify(asks) === JSON.stringify([on, '', '', '', off, on, '', '', '', off]), `FACE_EXEC 1 as a mode comes on, 2 as it goes off: ${JSON.stringify(asks)}`);
    const okScreen = S.must('ok'), list = [], a2 = [];
    S.must('wait:500');
    ok(/FUNC_DIRECT/.test(okScreen.gui), `OK opens the cell's own screen: ${okScreen.gui}`);
    for (let k = 0; k < 5; k++) { a2.push(S.must('right').asks.join()); S.must('wait:300'); list.push(S.mode()); }
    ok(list.slice(0, 4).join() === '2,4,3,1' && a2[0] === on && a2.slice(1, 4).every((x) => x === ''), `its list turns every mode on: ${list}, ${JSON.stringify(a2)}`);
    for (let k = 0; k < 5 && S.mode() !== 0; k++) { a2.push(S.must('left').asks.join()); S.must('wait:300'); }
    ok(S.mode() === 0 && a2.at(-1) === off, `and off: ${S.mode()}, ${JSON.stringify(a2)}`);
    S.must('right'); S.must('ok'); S.must('wait:500');
    ok(S.mode() !== 0, `a mode is on for the pictures: ${S.mode()}`);
    ok(S.must('s1').asks.join() === 'TAKE_MAIN>FACE_FD:16', 'S1 with it on');
    S.must('wait:800');
    const s2 = S.must('s2').asks; S.must('wait:1500');
    ok(s2.join() === SHOT(16).join() && S.s().camapp.images.length === 1, `S2 with it on: ${s2}, ${S.s().camapp.images.length} picture`);
    const { ran, files, mode } = recording(S);
    ok(ran && files === 1 && mode !== 0 && S.mode() !== 0, `REC with it on: a recording ${ran}, ${files} file, the mode ${mode} in it and ${S.mode()} after it`);
    quiet(S, ok);
  },
  async function(S, ok) {
    S.must('wait:1500'); S.must(`SET:${BUTTON}=${FACE_SCAN}`); S.must('wait:300');
    const got = [];
    for (let k = 0; k < 4; k++) { const a = S.must('front1').asks.join(); S.must('wait:800'); got.push(`${S.mode()} ${a.slice(-1)}`); }
    ok(got.join() === '2 1,0 2,2 1,0 2', `the button turns the mode on and off: ${got}`);
    // each mode as the panel's cell left it: off and on again by the button, then S1 and S2 with it on
    for (const k of PANEL.slice(1)) S.must(k);
    for (const want of [2, 4, 3, 1]) {
      S.must('main_dial:+1'); S.must('wait:300');
      const at = S.mode();
      S.must('ok'); S.must('wait:300'); S.must('ok'); S.must('wait:500');
      const off = S.must('front1').asks.join(); S.must('wait:800'); const m0 = S.mode();
      const on = S.must('front1').asks.join(); S.must('wait:800'); const m1 = S.mode();
      ok(at === want && m0 === 0 && m1 === want && off === 'TAKE_FUNC>FACE_EXEC:2' && on === 'TAKE_FUNC>FACE_EXEC:1', `mode ${want}: the panel ${at}, the button ${m0} (${off}), then ${m1} (${on})`);
      const s1 = S.must('s1').asks.join(); S.must('wait:800');
      const n = S.s().camapp.images.length, s2 = S.must('s2').asks.join(); S.must('wait:1500');
      ok(s1 === 'TAKE_MAIN>FACE_FD:16' && s2 === SHOT(16).join() && S.s().camapp.images.length === n + 1, `mode ${want}: S1 and S2 work with it on (${s1}; ${s2}; ${S.s().camapp.images.length - n} picture)`);
      S.must('ok'); S.must('wait:300');
    }
    quiet(S, ok);
  },
  async person(S, ok) {
    for (const k of ['scene:on', 'scene:preset=chart', PERSON(1.6), 'wait:1500', `SET:${BUTTON}=${FACE_SCAN}`, 'wait:500']) S.must(k);
    const face = S.s().cpu3.face, FACE_AT = { x: 90, y: 257, half: 60 }, chart = CHART, frame = () => marks(S, WHITE, FACE_AT);
    const bare = frame(), off = half(S, CENTRE);
    ok(face.offers === 0 && off.aim === null && off.status === 0 && off.at > 20 && off.lens === chart, `with the mode off no image is given, no frame drawn, and S1 focuses on the AF point: ${JSON.stringify([face.offers, bare, off])}`);
    S.must('front1'); S.must('wait:600');
    const seen = face.seen.map(({ x, y, size, eyes }) => [x, y, size, ...eyes.map(([a, b]) => (a[0] + b[0]) / 2)]), drawn = frame();
    ok(S.mode() === 2 && face.offers > 3 && JSON.stringify(seen) === '[[90,257,86,71.5,108]]' && drawn > bare + 400, `with it on the face is found and a white frame drawn on it: ${JSON.stringify(seen)}, ${bare} and then ${drawn} white pixels there, ${face.offers} images`);
    const eye = half(S, { x: 108, y: 243, half: 12 }), middle = marks(S, GREEN, CENTRE);
    ok(eye.aim === 'eye' && eye.status === 0 && eye.at > 60 && eye.lens === 1.6 && middle === 0, `S1 aims at the eye: ${JSON.stringify(eye)}, ${middle} green pixels at the AF point`);
    // a person too far away for the eyes (the firmware takes them of a face of 70 or more only, and holds the last ones
    // for a while: 0.5 s after, they are still there, 2.3 s after no more)
    S.must('scene:layer.1.depth_m=2.5'); S.must('wait:2500');
    const far = face.seen[0], small = half(S, { x: far.x, y: far.y, half: far.size });
    ok(small.aim === 'face' && small.at > 60 && small.lens === 2.5, `of a small face S1 aims at the face: ${JSON.stringify([far, small])}`);
    ok(frame() < drawn - 200 && marks(S, WHITE, { x: far.x, y: far.y, half: far.size }) > 200, 'the white frame has moved with the person');
    // nobody to be seen, then nobody at all, then the mode off with someone there
    S.must('scene:subject=none'); S.must(PERSON(1.6, -5)); S.must('wait:2500');
    const n = face.offers, away = half(S, CENTRE);
    ok(face.offers > n && face.seen.length === 0 && away.aim === null && away.at > 20 && away.lens === off.lens, `a face out of the frame is not found, and S1 is at the AF point again: ${JSON.stringify(away)}`);
    S.must('scene:subject=none'); S.must('wait:1000');
    const gone = half(S, CENTRE);
    ok(gone.aim === null && gone.at > 20 && gone.lens === off.lens, `nor is anybody with nobody there: ${JSON.stringify(gone)}`);
    S.must(PERSON(10000)); S.must('wait:1000');
    ok(face.seen.length === 0, `a person 10 km away, whose face is less than a pixel, is not found: ${JSON.stringify(face.seen)}`);
    S.must('scene:subject=none'); S.must(PERSON(1.6)); S.must('wait:500'); const back = frame();
    S.must('front1'); S.must('wait:600');
    const m = face.offers, left = frame(), after = half(S, CENTRE);
    ok(back > bare + 400 && left <= bare + 40 && face.offers === m && after.aim === null && after.lens === off.lens, `with the mode off again the frame goes: ${back} and then ${left} white pixels, ${JSON.stringify(after)}`);
    // the shots with a face there
    S.must('front1'); S.must('wait:600');
    const s2 = S.must('s2').asks; S.must('wait:1500');
    ok(s2.join() === SHOT(16).join() && S.s().camapp.images.length === 1, `S2 with a face found: ${s2}, ${S.s().camapp.images.length} picture`);
    S.must('ok'); S.must('wait:300');
    const { ran, files, mode, offers, faces } = recording(S);
    ok(ran && files === 1 && mode === 2 && offers > 3 && faces === 1 && face.seen.length === 1, `REC with a face there: a recording ${ran}, ${files} file, the mode ${mode} in it, ${offers} images and ${faces} face in its first second, ${face.seen.length} after it`);
    const used = S.x.player.stand_ins_in_use();
    ok(['S-TAKEFACE', 'S-FACEENG', 'A-FACEENG-1'].every((q) => used.includes(q)) && face.engines.e.every((e) => e.runs > 0), `the session lists them: ${JSON.stringify(face.engines.e.map((e) => e.runs))}`);
    quiet(S, ok);
  },
  async nobody(S, ok) {
    for (const k of ['scene:on', 'scene:preset=chart', PERSON(1.6), 'wait:1500', `SET:${BUTTON}=${FACE_SCAN}`, 'wait:300']) S.must(k);
    const FACE_AT = { x: 90, y: 257, half: 60 }, bare = marks(S, WHITE, FACE_AT);
    S.must('front1'); S.must('wait:600');
    const face = S.s().cpu3.face, left = marks(S, WHITE, FACE_AT), s1 = half(S, CENTRE);
    ok(face.offers > 3 && Math.abs(left - bare) <= 40 && s1.at > 20 && s1.lens === CHART && s1.status === 0 && s1.aim === null, `control: with engines that find nobody no frame is drawn (${bare}, ${left}) and S1 is at the AF point: ${JSON.stringify(s1)}`);
    quiet(S, ok);
  },
  async noaim(S, ok) {
    for (const k of ['scene:on', 'scene:preset=chart', PERSON(1.6), 'wait:1500', `SET:${BUTTON}=${FACE_SCAN}`, 'wait:300', 'front1', 'wait:600']) S.must(k);
    const s1 = half(S, { x: 108, y: 243, half: 12 });
    ok(s1.at > 60 && s1.lens === CHART && s1.status === 0, `control: the library's frame is on the eye and the lens at the AF point's chart: ${JSON.stringify(s1)}`);
    quiet(S, ok);
  },
  async shoot(S, ok) {
    const { runs, asks, ran, files } = shoot(S), used = S.x.player.stand_ins_in_use(), c3 = S.s().cpu3;
    ok(asks.map((q) => `${q.task}>${q.name}:${q.command}`).join() === ['TAKE_MAIN>FACE_FD:15', 'TAKE_MAIN>FACE_FD:15', ...SHOT(15)].join() && asks.every((q) => q.answer === 'native'), `FACE_FD answers 15, 10 and 9 itself: ${JSON.stringify(asks.map((q) => [q.task, q.name, q.command, q.answer]))}`);
    ok(ran && files === 1, `a recording between them: ${ran}, ${files} file`);
    ok(['H-CPU3FACE', 'S-FACEDICT'].every((n) => used.includes(n)) && !used.includes('S-TAKEFACE') && c3.face.offers === 0 && c3.tasks_started.slice(0, 2).join() === '0x3008,FACE_FD,0x3009,FACE_MAIN' && JSON.stringify(c3.face.loads.map((l) => l.slice(0, 2))) === '[[32779,1],[32779,0]]',
      `the tasks started, the dictionary not read: ${JSON.stringify([c3.tasks_started, c3.face.loads])}`);
    quiet(S, ok);
    S.close();
    const M = await open('no-cpu3face');
    try {
      const m = shoot(M);
      ok(m.asks.length === asks.length && m.asks.every((q) => q.answer === 'status 0'), `control: without the tasks S-TAKEREQ answers them: ${JSON.stringify(m.asks.map((q) => [q.name, q.command, q.answer]))}`);
      ok(new Set(runs).size >= 2 && runs.join() === m.runs.join(), `the frames are equal: ${runs} and ${m.runs}`);
    } finally { M.close(); }
  },
  async 'no-tasks'(S, ok) {
    const used = S.x.player.stand_ins_in_use();
    ok(S.s().cpu3.tasks_started.every(([, n]) => !/FACE/.test(n)) && !used.includes('H-CPU3FACE') && !used.includes('S-FACEDICT'), 'control: the tasks are not started');
    for (const k of PANEL) S.must(k);
    const r = S.step('main_dial:+1');
    ok(!r.ok && /TAKE_FUNC asks .*0x3001.* command 1 synchronously from 0x506d95e0/.test(r.stop ?? ''), `control: turning face detection on stops at FACE_EXEC: ${r.ok} ${r.stop?.slice(0, 300)}`);
  },
  async engine(S, ok) {
    S.must('wait:500');
    const { A } = await import('../src/fw/model.mjs'), { runtime } = await import('../src/lab/hle.mjs'), lab = S.s().lab;
    let stop = null;
    try { lab.call(A(0x50035AFD), { d0: 3, a0: runtime(0x505202F0), a1: 0 }, null, null, 200000); S.s().settle('the test\'s call on core 3'); } catch (e) { stop = String(e.message); }
    if (stop === null) { const r = S.step('wait:100'); stop = r.stop; }
    ok(/core 3 fault .* address 0x99600004 \(the face detector's engine at 0x99600000, IRQ 287: its result at 0x80000000 is not in the DRAM\)/.test(stop ?? ''), `core 3's start of the engine is refused by name: ${stop?.slice(0, 400)}`);
  },
};
function shoot(S) {
  const steps = ['wait:1500', 's1', 'wait:800'].map((k) => S.must(k)), rec = recording(S);
  steps.push(...rec.steps, ...['s2', 'wait:1500'].map((k) => S.must(k)));
  return { runs: steps.map((r) => r.frame), asks: steps.flatMap((r) => r.requests), ran: rec.ran, files: rec.files };
}

export async function faceSession(name) {
  const t = tester(), { ok } = t;
  let S = null;
  try { S = await open({ 'no-tasks': 'no-cpu3face', nobody: 'face-none', noaim: 'face-noaim' }[name] ?? null); await CASES[name](S, ok); } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { S?.close(); }
  return t;
}
export async function faceBody() {
  const t = tester(), { ok } = t;
  let S = null;
  try {
    S = await open();
    const { asks, ran, files } = shoot(S), c3 = S.s().cpu3, used = S.x.player.stand_ins_in_use();
    ok(c3 !== null && c3.face.f === null && c3.face.engines === null && c3.tasks_started.map(([, n]) => n).join() === 'DISP_FRAME' && !used.includes('H-CPU3FACE'), `${MODEL}: no face task to start: ${JSON.stringify(c3?.tasks_started)}`);
    ok(asks.length === 0 && ran && files === 1 && S.s().camapp.images.length === 1, `${MODEL}: S1, a recording and S2 ask for none: ${JSON.stringify(asks)}, a recording ${ran}, ${files} file, ${S.s().camapp.images.length} picture`);
  } catch (e) { ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { S?.close(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null, units = process.argv.includes('--units'), rs = [];
  if (only && !CASES[only]) { console.error(`no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  if (!only) rs.push(['the face engines', faceUnits()], ['the scene\'s person', personUnits()], ['the face tasks\' rule', faceFacts()]);
  if (!units && !ON_LAB_MODEL) rs.push([`the face tasks, ${MODEL}`, await faceBody()]);
  // (a mutant is the process's: the cases with one run last)
  else if (!units) for (const n of only ? [only] : ['panel', 'function', 'person', 'engine', 'shoot', 'no-tasks', 'nobody', 'noaim']) rs.push([`the face tasks, ${n}`, await faceSession(n)]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
