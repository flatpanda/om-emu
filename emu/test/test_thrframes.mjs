// The frames of TAKE's through image on the native route (--take native with --lv-frames on; src/lab/take.mjs S-THRSRC,
// H-EMS1INIT; docs/hle-gaps/4.2.md 4.2.18, 4.2.21): the camera driver's request 7 of TAKE_FUNC's through start gets its frames, TAKE's
// frame sequencer, TAKE_MOV's callbacks and its take job run them natively, and what waits for a frame gets it from there
//   CASES, one session each, --case NAME:
//     live         the option refused where TAKE is not native; the dial at P, 1.5 s: more than 60 frames, at most the one announced ahead holding an entry and a
//                  context; PLAY stops them: every entry and every context free, none more; back in the live view they go
//                  on, TAKE's records of requests not growing with them, and a full shot takes its picture; no
//                  0x250029xx (the sequencer's) or 0x250031xx (TAKE_MOV's) log
//     movie        the change to Movie (E147's switch): TAKE_FUNC_CP 85 waits, the announcement's own call at 0x506ddf22
//                  sets the bit and the guard, S-THRREADY is not used; then REC starts and stops a movie
//     power        a power-on in movie mode, whose TAKE_FUNC 25 waits for the same bit
//     drop         frames of the drive code 2 at P, which TAKE_MOV's begin gives no stage: each is dropped, no entry is kept
//     no-announce  (control, E143) the event 0xb00's bit 0x10000 left out: after the change to Movie the bit is not set
//     no-d00       (control, E143) drop without the event 0xd00: each dropped frame keeps its entry, and with none free the
//                  sequencer logs 0x25002902
//     track        the rider before the camera and subject detection on: TAKE_MOV's frames run LAF's chase cycle (EMS1 and
//                  TRC runs), MDET's main record is the rider's box and the list is empty, the watchdog's 0x420000fe is
//                  not logged; OFF empties the table, and ON after it tracks again (TRC's open after its runs)
//     no-ems1init  (control, E143) track without H-EMS1INIT: EMS1's runs end at the driver's watchdog, 0x420000fe
//     bc54-native  (control, E143) the frames' BC command 54 run natively: 0x2d000001, BC's fault byte for the session,
//                  which live does not log
//     rule         (E143, reading the three bodies' blocks) src/fw/facts.mjs ems1Init: each body's init, and refused
//                  where the boot stage's calls have another form
//     off          (control, E143) with --lv-frames off: no frame runs, and S-THRREADY answers the change to Movie
//   node emu/test/test_thrframes.mjs [--case NAME]      (OM_EMU_MODEL=E146 or E147: live to drop, and track)
import { fileURLToPath } from 'node:url';
import { A, MODEL, ON_LAB_MODEL } from '../src/fw/model.mjs';
import { notRun } from './testrun.mjs';

const h8 = (v) => '0x' + (v >>> 0).toString(16);
const BODY_OPTS = ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' };       // (test_take_native.mjs's)
// the sequencer's six entries (its init 0x506e0053: the size and the base; +0 the frame's id, -1 free), TAKE_MOV's list of
// free contexts and how many there are (0x506e4ef7), and the setter's call after BC's request (0x506ddf22), whose next
// instructions store the guard. E146's and E147's: the same functions (D)
const SEQ = {
  E143: { entries: 0x62A41720, size: 368, list: 0x62A484A8, contexts: 5, setter: 0x506DDF22 },
  E146: { entries: 0x62A6C92C, size: 400, list: 0x62A742A4, contexts: 7, setter: 0x506C2DED },
  E147: { entries: 0x62A6A680, size: 400, list: 0x62A71FC0, contexts: 7, setter: 0x506E45D2 },
}[MODEL];
const GUARD = A(0x62A415BF), HOME = A(0x62A48608), MAIN_STATE = A(0x62A3F018);

export const CASES = {
  live: {}, movie: {}, power: {}, drop: {}, track: {}, 'no-ems1init': { mutant: 'thrsrc-no-ems1init' },
  'no-announce': { mutant: 'thrsrc-no-announce' }, 'no-d00': { mutant: 'thrsrc-no-d00' }, off: { off: true },
  'bc54-native': { mutant: 'bc54-native' }, rule: { rule: true },
};
export const casesOf = (model) => Object.keys(CASES).filter((c) => model === 'E143' || !(CASES[c].mutant || CASES[c].off || CASES[c].rule));

async function open({ mutant = null, off = false }, args = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', lv_frames: off ? 'off' : 'on', ...BODY_OPTS, ...args, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.open_session();
  return attach(pl);
}
function attach(pl) {
  const s = pl.session, lab = s.lab, ca = s.camapp, take = ca.take, sim = lab.sim, sets = [];
  lab.observe(SEQ.setter, () => sets.push(lab.lab_time()), 'test: the announcement\'s call of the setter');
  const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 10e6)); };
  const key = (k, d) => { s.key(k, d); ca.pump(); };
  const press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); };
  const movie = () => {
    if (MODEL === 'E147') pl.run_input({ type: 'switch', id: 'still_movie', value: 1 });
    else s.switch_input('mode_dial', s.status().mode_dial_positions.map((p) => p.name).indexOf('MOVIE'));
    ca.pump();
  };
  const held = () => Array.from({ length: 6 }, (_, k) => sim.u32(SEQ.entries + SEQ.size * k) >>> 0).filter((id) => id !== 0xFFFFFFFF);
  const free = () => u16((sim.u32(SEQ.list) >>> 0) + 12);
  const logs = () => lab.kernel.errors.map(([c]) => c >>> 0).filter((c) => [0x250029, 0x250031].includes(c >>> 8));
  const faults = () => lab.kernel.errors.filter(([c]) => c >>> 0 === 0x2D000001).length;      // BC's error routine
  const waits = () => take.requests.filter((q) => q.name === 'through frame-path flag');
  const byte = (a) => sim.read(a, 1)[0];
  return { pl, s, lab, ca, take, sim, sets, idle, key, press, movie, held, free, logs, faults, waits, byte, run: take.thr_run, state: () => u16(MAIN_STATE) };
}

export async function ems1Rule() {
  const bad = [], fs = await import('node:fs'), path = await import('node:path');
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { ems1Init } = await import('../src/fw/facts.mjs'), { MODELS, romPath } = await import('../src/fw/models.mjs'), { PORTS } = await import('../src/fw/ports.mjs');
  const refused = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
  for (const [m, want] of Object.entries({ E143: 0x501A6827, E146: 0x501AB5EC, E147: 0x501B35E0 })) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`the EMS1 init's rule on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), main = m === 'E143' ? 0x50399619 : PORTS[m][0x50399619];
    ok(ems1Init(img, main) === want, `${m}: the EMS1 driver's init ${h8(ems1Init(img, main))}`);
    if (m !== 'E143') continue;
    img[0x1E8F60 + 6] = 8;
    ok(/^ems1Init: 0 boot stages/.test(refused(() => ems1Init(img, main))), 'control: the call before it in another form is refused');
  }
  return { checks, bad };
}

export async function thrSession(name) {
  if (CASES[name].rule) return ems1Rule();
  const bad = [], c = CASES[name], tag = `${MODEL} ${name}`;
  let checks = 0, x = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const clean = () => ok(x.logs().length === 0, `${tag}: no log 0x250029xx or 0x250031xx: ${x.logs().map(h8)}`);
  const stopped = (what) => ok(x.held().length === 0 && x.free() === SEQ.contexts && x.byte(HOME) === 1, `${tag}: ${what}: all six entries free (held ${x.held().map(h8)}), ${x.free()} of ${SEQ.contexts} contexts in the list, the byte of all in ${x.byte(HOME)}`);
  const recorded = () => {
    const phases = [];
    for (const ms of [3000, 2000]) { x.press('rec'); x.idle(ms); phases.push(x.ca.movframes ? x.ca.movframes.stopped === null : null); }
    ok(phases.join() === 'true,false', `${tag}: REC starts a movie and stops it: ${phases}`);
  };
  try {
    x = await open(c);
    x.idle(1500);
    const { run, take } = x, used = () => x.pl.stand_ins_in_use(), n0 = run.frames;
    if (name === 'track' || name === 'no-ems1init') {
      const m = x.ca.mdet, table = x.ca.subject.f.table, ems1 = x.lab.sim.m.devices.ems1, EMS1_WATCHDOG = 0x420000FE;
      const { TABLE_BOX } = await import('../src/lab/subject.mjs');
      const { settingNames } = await import('../host/setnames.mjs'), kind = (v) => x.s.step(`SET:${settingNames(MODEL).id('MODE_SUBJECT_DETECT')}=${v}`);   // (MOTOR_SPORTS 1, OFF 0)
      const main = () => (x.byte(table.main[0]) === 1 ? TABLE_BOX[table.size](new Uint16Array(x.sim.read(table.main[1], table.size).slice().buffer)) : null);
      const near = (r) => { const b = m.boxes?.[0]; return !!(r && b) && r.every((v, i) => Math.abs(v - b[i]) <= 2); };
      const watchdog = () => x.lab.kernel.errors.filter(([c]) => c >>> 0 === EMS1_WATCHDOG).length;
      const st = () => ({ main: main(), box: m.boxes?.[0] ?? null, list: x.byte(table.count), ems1: ems1.runs, trc: m.pdt?.e.trc.runs ?? 0, watchdog: watchdog() });
      x.s.scene_input({ liveview: true, preset: 'moving', layer: { index: 1, speed: 0 } });
      x.idle(500);
      kind(1); x.idle(1500);
      const a = st();
      if (c.mutant) ok(a.ems1 > 0 && a.watchdog > 0 && !used().includes('H-EMS1INIT'), `${tag} (control): each EMS1 run ends at the driver's watchdog: ${JSON.stringify(a)}`);
      else {
        ok(near(a.main) && a.list === 0 && a.ems1 > 10 && a.trc > 20 && a.watchdog === 0 && used().includes('H-EMS1INIT'), `${tag}: MDET tracks the rider, its main record on the box offered: ${JSON.stringify(a)}`);
        kind(0); x.idle(1000);
        const b = st();
        ok(b.main === null && b.list === 0, `${tag}: OFF empties the frame table: ${JSON.stringify(b)}`);
        kind(1); x.idle(1500);
        const d = st();
        ok(near(d.main) && d.trc > b.trc + 20 && d.watchdog === 0, `${tag}: ON again tracks again: ${JSON.stringify(d)}`);
        clean();
      }
    } else if (name === 'bc54-native') {
      ok(n0 > 60 && x.faults() > 0, `${tag} (control): on ${n0} frames BC's error routine runs ${x.faults()} times`);
    } else if (name === 'live') {
      ok(x.faults() === 0, `${tag}: BC's fault byte stays 0: 0x2d000001 logged ${x.faults()} times`);
      let refused = null;
      try { const { Player } = await import('../src/lab/player.mjs'); new Player({ ...x.pl.a, take: 'stand-in' }, x.pl.env).new_session(); } catch (e) { refused = e.message; }
      ok(/--lv-frames on: needs TAKE native/.test(refused), `${tag}: refused with --take stand-in: ${refused}`);
      ok(n0 > 60 && run.dropped === 0 && used().includes('S-THRSRC'), `${tag}: ${n0} frames, ${run.dropped} of them dropped, S-THRSRC listed`);
      ok(x.held().length === 1 && x.held()[0] === take.thr_id + 1 && x.free() === SEQ.contexts - 1, `${tag}: between two frames the next one's entry and context alone are taken: ${x.held().map(h8)} after ${h8(take.thr_id)}, ${x.free()} of ${SEQ.contexts} free`);
      x.press('play'); x.idle(1000);
      const n1 = run.frames;
      stopped('PLAY stops the through image');
      x.idle(500);
      ok(run.frames === n1, `${tag}: and its frames: ${n1}, then ${run.frames}`);
      x.press('play'); x.idle(1500);
      ok(run.frames > n1 + 60 && run.dropped === 0, `${tag}: back in the live view the frames go on: ${n1}, then ${run.frames}`);
      // the frames leave no entry behind: only the first one's BC command 50 is recorded, and the logs are cut (trim)
      const kept = () => [take.requests.length, take.bc_answers.length], k0 = kept(), n2 = run.frames;
      x.idle(1000);
      const k1 = kept();
      take.log.push(...Array.from({ length: 3000 }, () => ['test', '']));
      x.s.trim(2000);
      ok(run.frames > n2 + 30 && k1.every((v, i) => v - k0[i] <= 4) && take.log.length === 2000 && take.bc_frames > 60 && used().includes('S-TAKEBC'), `${tag}: ${run.frames - n2} frames more, TAKE's records ${k0} -> ${k1}, its log cut to ${take.log.length}; ${take.bc_frames} BC commands 50`);
      x.key('s1', 'down'); x.idle(600); x.key('s2', 'down'); x.idle(60); x.key('s2', 'up'); x.idle(50); x.key('s1', 'up'); x.idle(2500);
      ok(x.ca.images.length === 1 && x.state() === 0, `${tag}: a full shot takes its picture (${x.ca.images.length}), TAKE_MAIN in ${x.state()}`);
      clean();
    } else if (name === 'drop') {
      take.thr_code = 2;
      x.idle(500);
      ok(run.dropped >= 25 && run.dropped >= run.frames - n0 - 1 && x.held().length <= 1, `${tag}: frames of code 2 are dropped: ${run.dropped} of ${run.frames - n0}, entries held ${x.held().map(h8)}`);
      take.thr_code = 0;
      const d = run.dropped, f = run.frames;
      x.idle(200);
      ok(run.frames - f >= 10 && run.dropped <= d + 1, `${tag}: the ones of code 0 after them are taken: ${run.frames - f} frames in 200 ms, ${run.dropped - d} dropped`);
      clean();
      x.press('play'); x.idle(1000);
      stopped('after PLAY');
    } else if (name === 'no-d00') {
      take.thr_code = 2;
      x.idle(500);
      ok(x.held().length === 6 && x.logs().includes(0x25002902), `${tag} (control): the dropped frames keep their entries (${x.held().map(h8)}), 0x25002902 logged: ${[...new Set(x.logs())].map(h8)}`);
    } else if (name === 'power') {
      x.movie(); x.idle(1000);
      x.pl.power('off');
      x.pl.control({ type: 'control', op: 'power', value: 1 });
      x = attach(x.pl);
      x.idle(1500);
      const st = x.s.status();
      ok(st.gui_name === 'SS_COMMON/ID_ST_CA_REQ_DISP' && x.s.get(44) === 1 && x.waits().length === 0 && x.take.thr_ready_sets === 0, `${tag}: the start reaches ${st.gui_name} in movie mode (44: ${x.s.get(44)}) without S-THRREADY (${x.take.thr_ready_sets})`);
      ok(x.run.frames > 30 && x.byte(GUARD) === 1, `${tag}: on ${x.run.frames} frames, the guard ${x.byte(GUARD)}`);
      clean();
    } else {
      const r0 = take.requests.length;
      x.sets.length = 0;
      x.movie(); x.idle(1500);
      const cp = take.requests.slice(r0).some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC_CP' && q.command === 85);
      if (c.off) ok(cp && run.frames === 0 && take.thr_ready_sets === 1 && x.sets.length === 0 && !used().includes('S-THRSRC'), `${tag} (control): no frame (${run.frames}), S-THRREADY answers TAKE_FUNC_CP 85: ${take.thr_ready_sets}`);
      else if (c.mutant) ok(cp && x.sets.length === 0 && x.byte(GUARD) === 0 && take.thr_ready_sets === 0, `${tag} (control): TAKE_FUNC_CP 85 waits and nothing sets the bit: ${x.sets.length} calls, the guard ${x.byte(GUARD)}`);
      else {
        ok(cp && x.sets.length === 1 && x.byte(GUARD) === 1, `${tag}: TAKE_FUNC_CP 85 taken, one call of the setter at ${h8(SEQ.setter)}, the guard 1: ${cp} ${x.sets.length} ${x.byte(GUARD)}`);
        ok(take.thr_ready_sets === 0 && !used().includes('S-THRREADY') && x.waits().length === 0, `${tag}: S-THRREADY not in use: ${take.thr_ready_sets}`);
        ok(x.held().length <= 3 && run.dropped === 0, `${tag}: entries held ${x.held().map(h8)}, frames dropped ${run.dropped}`);
        recorded();
        clean();
      }
    }
    ok(x.pl.phase === 'running', `${tag}: the session runs on: ${x.pl.phase}`);
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); checks++; }
  try { x?.pl.close_session(); } catch { /* closed */ }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--case'), only = at > 0 ? process.argv[at + 1] : null;
  if (only && !CASES[only]) { console.error(`test_thrframes.mjs: no case ${only}: ${Object.keys(CASES).join(' ')}`); process.exit(2); }
  let failed = 0;
  for (const name of only ? [only] : casesOf(MODEL)) {
    const r = await thrSession(name);
    console.log(`the through image's frames, ${MODEL} ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
