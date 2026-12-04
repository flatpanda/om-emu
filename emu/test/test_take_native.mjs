// The TAKE probe's native route (--take native, E143; src/lab/take.mjs, src/lab/camapp.mjs take_native_post;
// docs/hle-gaps/4.1.md 4.1.28): under control camapp 3, the probe's tasks natively (TAKE_FUNC, TAKE_FUNC_CP,
// TAKE_MAIN, TAKE_MAIN_CP, TAKE_FOCUS, TAKE_EXPOSE, TAKE_POWER_MANAGER, the strobe's), S-TAKEAE for TAKE_EXPOSE's
// frame-bound commands and S-TAKEPIC's capture taken off before TAKE_MAIN, at the probe's lever (API_LEVER_SW_2, MF):
//   nativeSession  two full shots: S1 is TAKE_MAIN's own take-ready (event 794 after TAKE_EXPOSE 0x500, answered by
//                  S-TAKEAE, and TAKE_MAIN's 0x04080032; no S-TAKERDY), S2's take-picture request is held by S-TAKEPIC
//                  and never reaches TAKE_MAIN (791, 790, 786 as on the default), the releases' stop (TAKE_EXEC
//                  command 7) is TAKE_MAIN's in RdyTrig2Wait (RdyAbort: TAKE_FOCUS 0x401, TAKE_EXPOSE 0x501, BC_EXEC
//                  38, the camera driver's request 145, its reply), 793 and 1078 and STANDBY; a picture a shot; TAKE_MAIN
//                  back in Idle; S-MODACK answers neither TAKE_FUNC's nor TAKE_EXEC's queue; S-RELSEQ, S-TAKERDY and
//                  S-AFRESULT not in use
//   recSession     REC at the dial's Movie: the movie recorder's prepare (TAKE_EXEC 2, synchronous) is TAKE_MAIN's movie
//                  take-ready (794, RecReady 344 in 113), TAKE_FUNC 30 starts the recording (340 in 114, phase 115);
//                  REC again stops it (TAKE_FUNC 31: MOV_COMMAND 17 answered on TAKE_FUNC_POST by S-TAKEREQ, its
//                  synchronous request to TAKE_FUNC_CP natively; 1097 in 115, 341 in 117, STANDBY); back at P a full
//                  shot takes a picture; S-TAKERDY not in use
//   control        the mutant no-takeae: TAKE_EXPOSE 0x500 is posted natively, TAKE_MAIN stays in RdyFcsRdy3 with the
//                  pending bits 0x200 (TAKE_EXPOSE's token 15, behind EXP_MOVIE's frame wait), so the release's stop
//                  stays in TAKE_EXEC and the sequence does not leave END_WAIT (111)
//   node emu/test/test_take_native.mjs [session|rec|control]
import { fileURLToPath } from 'node:url';

const h8 = (v) => '0x' + (v >>> 0).toString(16);
const MAIN_STATE = 0x62A3F018, MAIN_STATES = 0x605BFBC8, MAIN_PENDING = 0x62A3F03C;
const SEQ_PHASE_EVENT = 0x50c5b313, HISTOGRAM = 944;

async function open(extra = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, take: 'native', ...extra }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, take = ca.take;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const u16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
  const str = (a) => { let t = ''; for (let c; (c = lab.sim.read(a + t.length, 1)[0]) && t.length < 32;) t += String.fromCharCode(c); return t; };
  const state = () => str(lab.sim.u32(MAIN_STATES + 20 * u16(MAIN_STATE) + 4) >>> 0);
  const seq = [];
  lab.observe(SEQ_PHASE_EVENT, (l, r) => { const e = l.sim.u32((r.sp >>> 0) + 16) & 0xFFFF; if (e !== HISTOGRAM) seq.push(`${r.d3 >>> 0}:${e}`); }, 'test: the sequence\'s phase and event');
  // one full shot: the sequence's events by key, the record of TAKE from S1 on, the pictures
  const shot = () => {
    const n0 = ca.card_images(), r0 = take.requests.length, out = {};
    seq.length = 0; s.key('s1', 'down'); ca.pump(); idle(600); out.s1 = seq.splice(0);
    out.after_s1 = [state(), lab.sim.u32(MAIN_PENDING) >>> 0];
    s.key('s2', 'down'); ca.pump(); idle(700); out.s2 = seq.splice(0);
    s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(3000); out.up = seq.splice(0);
    out.pics = ca.card_images() - n0;
    out.rq = take.requests.slice(r0);
    out.state = state();
    return out;
  };
  const names = s.status().mode_dial_positions.map((p) => p.name);
  const dial = (name) => { s.switch_input('mode_dial', names.indexOf(name)); ca.pump(); };
  return { pl, s, lab, ca, take, idle, shot, dial, seq };
}
const has = (rq, f) => rq.findIndex(f);

export async function nativeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = '--take native';
  let x = null;
  try {
    x = await open();
    const { pl, ca, take, idle, shot } = x;
    ok(!ca.module_queues.has(0x5E) && !ca.module_queues.has(0x5A) && take.native_route && ca.take_native && !ca.takerdy_on && ca.takepic_on,
      `${tag}: S-MODACK answers neither TAKE_FUNC (0x5e) nor TAKE_EXEC (0x5a); S-TAKERDY off, S-TAKEPIC on the native route`);
    idle(1000);
    for (const n of [1, 2]) {
      const o = shot(), rq = o.rq;
      ok(JSON.stringify(o.s1) === JSON.stringify(['101:826', '102:794']), `${tag} shot ${n}: S1 is 826 in 101, then TAKE_MAIN's take-ready brings 794 in 102: ${o.s1}`);
      const ready = has(rq, (q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 0);
      const ae = has(rq, (q, k) => k > ready && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.name === 'TAKE_EXPOSE' && q.command === 0x500 && /^S-TAKEAE/.test(q.answer));
      const tok15 = has(rq, (q, k) => k > ae && q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_POST' && q.token === 15);
      const ev = has(rq, (q, k) => k > ready && q.dir === 'out' && q.task === 'TAKE_MAIN' && q.event === 0x04080032);
      ok(ready >= 0 && ae > ready && tok15 > ae && ev > ready, `${tag} shot ${n}: TAKE_MAIN takes command 0, posts 0x04080032, asks TAKE_EXPOSE 0x500 (S-TAKEAE) and takes its token 15: ${ready} ${ev} ${ae} ${tok15}`);
      ok(o.after_s1[0] === 'RdyTrig2Wait' && o.after_s1[1] === 0, `${tag} shot ${n}: after S1 TAKE_MAIN waits in RdyTrig2Wait with no pending bit: ${o.after_s1[0]} ${h8(o.after_s1[1])}`);
      ok(JSON.stringify(o.s2) === JSON.stringify(['103:824', '106:791', '106:790', '109:786']), `${tag} shot ${n}: S2 is 824 in 103, then 791, 790 and 786 (S-TAKEPIC, S-TAKECMPL): ${o.s2}`);
      ok(!rq.some((q) => q.dir === 'in' && q.queue === 'TAKE_EXEC' && q.command === 11), `${tag} shot ${n}: the take-picture request (TAKE_EXEC 11) never reaches TAKE_MAIN`);
      const stop = has(rq, (q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 7 && q.handler === 0x503C4047);
      const asks = rq.slice(stop).filter((q) => q.dir === 'out' && q.task === 'TAKE_MAIN').map((q) => (q.event !== undefined ? 'event' : q.status !== null && q.command === null ? 'reply' : `${q.name.replace(/ \(.*$/, '')}:${q.command}`));
      ok(stop >= 0 && ['TAKE_FOCUS:1025', 'TAKE_EXPOSE:1281', 'BC_EXEC:38', 'camera driver request 145:145', 'reply'].every((a) => asks.includes(a)),
        `${tag} shot ${n}: the stop is TAKE_MAIN's command 7 in RdyTrig2Wait (0x503c4047): RdyAbort asks TAKE_FOCUS 0x401, TAKE_EXPOSE 0x501, BC_EXEC 38, request 145 and replies: ${asks.join(' ')}`);
      ok(JSON.stringify(o.up) === JSON.stringify(['109:828', '110:827', '111:793', '111:1078', '101:1168', '101:782']), `${tag} shot ${n}: the releases, 793 and 1078, back in STANDBY: ${o.up}`);
      ok(o.pics === 1 && o.state === 'Idle', `${tag} shot ${n}: one picture (${o.pics}), TAKE_MAIN back in Idle (${o.state})`);
    }
    const used = pl.stand_ins_in_use();
    ok(['S-TAKEAE', 'S-TAKEPIC', 'S-TAKECMPL', 'H-TAKEMAIN', 'H-TAKEFOCUS', 'H-TAKEINIT', 'S-TAKEREQ'].every((n) => used.includes(n)) && !['S-RELSEQ', 'S-TAKERDY', 'S-AFRESULT'].some((n) => used.includes(n)),
      `${tag}: the stand-ins: ${used.filter((n) => /TAKE|RELSEQ|AFRES/.test(n)).join(' ')}`);
    ok(pl.phase === 'running', `${tag}: the session runs on: ${pl.phase}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

export async function recSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = '--take native, REC at Movie';
  let x = null;
  try {
    x = await open();
    const { pl, s, ca, take, idle, dial, seq, shot } = x;
    idle(1000);
    dial('MOVIE'); idle(1500);
    const r0 = take.requests.length;
    seq.length = 0;
    s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(3000);
    const start = seq.splice(0), rq = take.requests.slice(r0);
    ok(['113:794', '113:344', '114:340'].every((e) => start.includes(e)) && start.some((e) => e.startsWith('115:')), `${tag}: the prepare's take-ready (794), RecReady (344) in 113, the recording's start (340) in 114, phase 115: ${start}`);
    ok(rq.some((q) => q.dir === 'in' && q.task === 'TAKE_MAIN' && q.queue === 'TAKE_EXEC' && q.command === 2) && rq.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 30),
      `${tag}: TAKE_MAIN takes the prepare (TAKE_EXEC 2), TAKE_FUNC takes command 30`);
    const r1 = take.requests.length;
    s.key('rec', 'down'); ca.pump(); idle(100); s.key('rec', 'up'); ca.pump(); idle(2000);
    const stop = seq.splice(0), rq2 = take.requests.slice(r1);
    ok(['115:1097', '117:341'].every((e) => stop.includes(e)) && stop.at(-1)?.startsWith('101:'), `${tag}: the stop: 1097 in 115, 341 in 117, back in STANDBY: ${stop}`);
    ok(rq2.some((q) => q.dir === 'in' && q.task === 'TAKE_FUNC' && q.command === 31) && rq2.some((q) => q.dir === 'out' && q.name === 'MOV_COMMAND' && q.command === 17 && /TAKE_FUNC_POST/.test(q.answer)),
      `${tag}: TAKE_FUNC 31 posts MOV_COMMAND 17, answered on TAKE_FUNC_POST`);
    dial('P'); idle(1500);
    const o = shot();
    ok(o.pics === 1 && o.state === 'Idle', `${tag}: back at P a full shot takes a picture (${o.pics}), TAKE_MAIN in ${o.state}`);
    ok(!pl.stand_ins_in_use().includes('S-TAKERDY') && pl.phase === 'running', `${tag}: no S-TAKERDY; the session runs on (${pl.phase})`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

export async function nativeControl() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const tag = '--take native, the mutant no-takeae';
  let x = null;
  try {
    x = await open({ x_mutant: 'no-takeae' });
    x.idle(1000);
    const o = x.shot();
    ok(o.after_s1[0] === 'RdyFcsRdy3' && o.after_s1[1] === 0x200 && !o.rq.some((q) => /^S-TAKEAE/.test(q.answer ?? '')),
      `${tag}: after S1 TAKE_MAIN waits in RdyFcsRdy3 for TAKE_EXPOSE's token 15 (pending 0x200): ${o.after_s1[0]} ${h8(o.after_s1[1])}`);
    ok(o.rq.some((q) => q.task === 'TAKE_EXPOSE' && q.dir === 'out' && q.name === 'EXP_MOVIE' && q.command === 0x509), `${tag}: TAKE_EXPOSE 0x500 asks EXP_MOVIE 0x509 natively`);
    ok(!o.rq.some((q) => q.dir === 'in' && q.queue === 'TAKE_EXEC' && q.command === 7) && !o.up.includes('111:793'),
      `${tag}: the release's stop stays in TAKE_EXEC, no 793: ${o.up}`);
    ok(!x.pl.stand_ins_in_use().includes('S-TAKEAE'), `${tag}: S-TAKEAE not in use`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); checks++; }
  x?.pl.close_session();
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? 'all';
  const parts = { session: nativeSession, rec: recSession, control: nativeControl };
  const run = which === 'all' ? Object.keys(parts) : [which];
  let failed = 0;
  for (const k of run) {
    if (!parts[k]) { console.error(`test_take_native.mjs: ${k}: not session, rec or control`); process.exit(2); }
    const r = await parts[k]();
    console.log(`the TAKE native route (E143) ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
