// CPU 3's face detector tasks natively (src/lab/face.mjs H-CPU3FACE, S-FACEDICT; src/dev/faceeng.mjs; src/fw/facts.mjs
// faceTasks; docs/hle-gaps/4.6.md 4.6.30):
//   faceUnits    (firmware-free) the two engines refuse every access by name, a debugger's too, raise no IRQ, and leave
//                the pages beside them alone
//   faceFacts    (the blocks) the rule's places on E143 against the literals read by hand, nothing on E146 and E147,
//                and its refusals on copies: no FACE_MAIN start, no boot step, a bind of another queue, a second create
//   CASES        (E143) one session each, --case NAME:
//     panel        the live control panel's face cell through every mode both ways and its OK screen: setting 241
//                  (MODE_FACE_SCAN) takes its five values, FACE_EXEC gets 1 when a mode comes on, 2 when it goes off
//                  and nothing between two modes; S1, S2 and REC with a mode on
//     function     the function 241 on a button turns the last mode on and off, each mode as the panel left it, and S1
//                  and S2 work with it on
//     shoot        S1, REC and S2 with detection off: FACE_FD takes and answers 15, 10 and 9, S-TAKEREQ none of them,
//                  and every frame equals that of the mutant's session, which is
//     no-tasks     (control, the mutant no-cpu3face) the same: S-TAKEREQ answers FACE_FD, and the panel's first step
//                  stops at FACE_EXEC, the queue no task reads
//     engine       the test's own call on core 3 of the engine's start (0x50520f34) is refused with the engine's name
//   faceBody     (E146, E147) no such task: nothing started or listed, and S1, S2 and REC ask for none
//   node emu/test/test_face.mjs [--units] [--case NAME]      (OM_EMU_MODEL=E146 or E147: faceBody)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createMachine } from '../src/machine.mjs';
import { FaceEngines, FACE_ENGINES } from '../src/dev/faceeng.mjs';
import { BUS } from '../src/core/mem.mjs';
import { faceTasks, taskStarts } from '../src/fw/facts.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { PORTS } from '../src/fw/ports.mjs';

const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const hex = (v) => '0x' + (v >>> 0).toString(16);

export function faceUnits() {
  const t = tester(), { ok } = t, m = createMachine({ rom: new Uint8Array(0x100), insnLimit: 0 }), said = [];
  m.stderr = (x) => said.push(x);
  const u = new FaceEngines(m), P = 0xA3000200, fault = (code) => { m.dbgWrite(P, Uint8Array.from(code)); const r = m.getRegs(); r[9] = P; m.setRegs(r); try { m.step(); } catch { /* the stop */ } };
  const le = (a) => [0, 8, 16, 24].map((s) => (a >>> s) & 0xFF);
  ok(FACE_ENGINES.map((e) => `${hex(e.base)}/${e.irq}`).join() === '0x99600000/287,0x99a00000/286' && u.refused.length === 0, 'the engines and their IRQs, none reached for');
  fault([0xFC, 0x81, ...le(0x99600000)]);                                                     // mov d0,(0x99600000)
  fault([0xFC, 0xA4, ...le(0x99A04020)]);                                                     // mov (0x99a04020),d0
  ok(u.refused.length === 2 && u.refused[0].write && u.refused[0].address === 0x99600000 && !u.refused[1].write && u.refused[1].address === 0x99A04020 && u.refused[1].pc === P,
    `a store to the first engine and a load from the second are refused: ${JSON.stringify(u.refused)}`);
  ok(/REFUSED write 0x99600000 .*the face detector's engine at 0x99600000, IRQ 287: not modelled/.test(said.join('\n')) && /REFUSED read 0x99a04020 .*engine at 0x99a00000, IRQ 286/.test(said.join('\n')),
    `each by name: ${said.join(' | ').slice(0, 400)}`);
  ok(/^the face detector's engine at 0x99a00000/.test(u.at(0x99A04020) ?? '') && u.at(0x99605000) === null && u.at(0x98000000) === null, `an address's engine, for a stop's message: ${u.at(0x99A04020)}`);
  let dbg = null;
  try { m.dbgRead(0x99600000, 4); } catch (e) { dbg = e; }
  ok(dbg !== null && u.refused.length === 2, 'a debugger read is refused too, and not listed');
  let direct = null;
  try { u.refuse(FACE_ENGINES[0], false, 0x99600000, 4, 0, true); } catch (e) { direct = e; }
  ok(direct === BUS && [286, 287].every((q) => !m.devices.intc.driven[q]), 'a refusal is a bus error, and neither IRQ has a source');
  fault([0xFC, 0xA4, ...le(0x99605000)]);
  ok(u.refused.length === 2, 'the page after the engine is not its');
  return t;
}

const E143_FACE = { fd: { site: 0x501E9685, word: 0x600436B2 }, main: { site: 0x501E96A7, word: 0x600436B4 }, init: 0x505171AE, call: 0x5002427B, loads: [0x505171D3, 0x505171FA],
  queues: { exec: 0x600436F0, fd: 0x600436F2, flag: 0x600436DA } };
export function faceFacts(notRun = (what, why) => console.log(`NOT RUN: ${what}: ${why}`)) {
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
        frame: w && createHash('sha256').update(new Uint8Array(w.buffer ?? w, w.byteOffset ?? 0, w.byteLength)).digest('hex').slice(0, 16) };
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
    for (const k of ['rec', 'wait:1000', 'rec', 'wait:1500']) S.must(k);
    ok(S.mode() !== 0, 'REC with it on');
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
  async shoot(S, ok) {
    const { runs, asks } = shoot(S), used = S.x.player.stand_ins_in_use(), c3 = S.s().cpu3;
    ok(asks.map((q) => `${q.task}>${q.name}:${q.command}`).join() === ['TAKE_MAIN>FACE_FD:15', ...SHOT(15)].join() && asks.every((q) => q.answer === 'native'), `FACE_FD answers 15, 10 and 9 itself: ${JSON.stringify(asks.map((q) => [q.task, q.name, q.command, q.answer]))}`);
    ok(['H-CPU3FACE', 'S-FACEDICT'].every((n) => used.includes(n)) && c3.tasks_started.slice(0, 2).join() === '0x3008,FACE_FD,0x3009,FACE_MAIN' && JSON.stringify(c3.face.loads.map((l) => l.slice(0, 2))) === '[[32779,1],[32779,0]]',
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
    try { lab.call(A(0x50035AFD), { d0: 3, a0: runtime(0x50520F34), a1: 0 }, null, null, 200000); S.s().settle('the test\'s call on core 3'); } catch (e) { stop = String(e.message); }
    if (stop === null) { const r = S.step('wait:100'); stop = r.stop; }
    ok(/core 3 fault .* address 0x99600000 \(the face detector's engine at 0x99600000, IRQ 287: not modelled\)/.test(stop ?? ''), `core 3's start of the engine is refused by name: ${stop?.slice(0, 400)}`);
  },
};
function shoot(S) {
  const runs = [], asks = [];
  for (const k of ['wait:1500', 's1', 'wait:800', 'rec', 'wait:1000', 'rec', 'wait:1500', 's2', 'wait:1500']) { const r = S.must(k); runs.push(r.frame); asks.push(...r.requests); }
  return { runs, asks };
}

export async function faceSession(name) {
  const t = tester(), { ok } = t;
  let S = null;
  try { S = await open(name === 'no-tasks' ? 'no-cpu3face' : null); await CASES[name](S, ok); } catch (e) { ok(false, `the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { S?.close(); }
  return t;
}
export async function faceBody() {
  const t = tester(), { ok } = t;
  let S = null;
  try {
    S = await open();
    const { asks } = shoot(S), c3 = S.s().cpu3, used = S.x.player.stand_ins_in_use();
    ok(c3 !== null && c3.face.f === null && c3.face.engines === null && c3.tasks_started.map(([, n]) => n).join() === 'DISP_FRAME' && !used.includes('H-CPU3FACE'), `${MODEL}: no face task to start: ${JSON.stringify(c3?.tasks_started)}`);
    ok(asks.length === 0 && S.s().camapp.images.length === 1, `${MODEL}: S1, REC and S2 ask for none: ${JSON.stringify(asks)}, ${S.s().camapp.images.length} picture`);
  } catch (e) { ok(false, `${MODEL}: the session stopped: ${String(e?.stack ?? e).slice(0, 900)}`); } finally { S?.close(); }
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null, units = process.argv.includes('--units'), rs = [];
  if (only && !CASES[only]) { console.error(`no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  if (!only) rs.push(['the face engines\' refusals', faceUnits()], ['the face tasks\' rule', faceFacts()]);
  if (!units && !ON_LAB_MODEL) rs.push([`the face tasks, ${MODEL}`, await faceBody()]);
  // (a mutant is the process's: the cases with one run last)
  else if (!units) for (const n of only ? [only] : ['panel', 'function', 'engine', 'shoot', 'no-tasks']) rs.push([`the face tasks, ${n}`, await faceSession(n)]);
  for (const [n, r] of rs) { console.log(`${n}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); }
  process.exit(rs.some(([, r]) => r.bad.length) ? 1 : 0);
}
