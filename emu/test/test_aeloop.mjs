// S-AELOOP (src/lab/camapp.mjs; docs/hle-gaps/4.3.md 4.3.110): the exposure follows the light between inputs, on the body
// of OM_EMU_MODEL (bin/test.mjs runs E143, E146, E147, E144 and E118, each in a process of its own)
//   the scene's EV    a scene input gives another plan and other figures on the screen with no key pressed; an EV that
//                     changes with no input at all (where a screen without a plan, the menu, had the input) does too,
//                     within 300 ms
//   a moving light    with meter=frame a bright window that goes through the frame changes the plan with no input, no two
//                     plans less than 250 ms apart; with meter=ev, or standing still, it makes no plan
//   a still scene     the calls of the firmware and the lab time after 5 s are those of the mutant no-aeloop
//   the lock          under S1 the plan stays as the light changes, after an input too, and follows once S1 is up: by
//                     TAKE_EXPOSE's word on E143, E146 and E147, on the others by A-AELOCKOLD, which the session then
//                     names. Control: the mutant no-aelock plans under S1
//   the replay        the log of the session replayed gives the same plans at the same lab times, and the same figures
//   controls          the mutant no-aeloop keeps the plan until an input
//   node emu/test/test_aeloop.mjs
import zlib from 'node:zlib';
import crypto from 'node:crypto';

const TAKES = ['E143', 'E146', 'E147'];              // TAKE_EXPOSE runs
const J = JSON.stringify;

export async function aeLoopSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const open = (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, cam = s.camapp, plans = [], call = lab.call.bind(lab);
    let seq = 0, calls = 0;
    lab.call = (f, ...rest) => { calls++; return call(f, ...rest); };
    const take = cam.plan_take.bind(cam);
    cam.plan_take = (...a) => { const p = take(...a); plans.push([lab.lab_time(), p.bv, p.tv, p.av, p.sv]); return p; };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); idle(ms); };
    const scene = (change, ms = 600) => input({ type: 'scene', change }, ms), key = (id, action, ms) => input({ type: 'key', id, action }, ms);
    const now = () => [cam.plan.tv, cam.plan.av, cam.plan.sv].join();
    // the lowest tenth of the screen, the row of the exposure's figures (above it E118's changes with time by itself, X)
    const screen = () => { const [w, h, px] = s.frame('boundary'); return crypto.createHash('sha256').update(Uint32Array.from(px).slice(w * Math.floor(h * 0.9))).digest('hex'); };
    return { pl, s, lab, cam, plans, idle, input, scene, key, now, screen, calls: () => calls };
  };
  // one session's run; what each stage gave
  const run = (mutant) => {
    const r = open(mutant), { s, cam, lab, plans } = r, out = {};
    r.idle(3000);
    r.scene({ preset: 'grey', ev: 12 });
    out.at12 = [r.now(), r.screen()];
    r.scene({ ev: 7 });
    out.at7 = [r.now(), r.screen()];
    const still = [r.calls(), lab.lab_time(), plans.length];
    r.idle(5000);
    out.still = [r.calls() - still[0], lab.lab_time() - still[1], plans.length - still[2]];
    // a light that changed where no plan was made for it: no input comes after
    r.s.scene = { ...s.scene, ev: 12 };
    r.idle(300);
    out.unasked = [r.now(), r.screen()];
    r.scene({ ev: 12 });
    // the lock
    r.key('s1', 'down', 1000);
    out.s1 = r.now();
    r.scene({ ev: 7 });
    out.s1ev = r.now();
    r.key('s1', 'up', 1000);
    out.s1up = r.now();
    out.assumed = r.pl.stand_ins_in_use().includes('A-AELOCKOLD');
    out.phase = r.pl.phase;
    out.used = cam.plans_looped;
    r.pl.close_session();
    return out;
  };
  const a = run(), c = run('no-aeloop');
  ok(a.phase === 'running' && c.phase === 'running', `the sessions run: ${a.phase}, ${c.phase}`);
  ok(a.at12[0] !== a.at7[0] && a.at12[1] !== a.at7[1], `a scene input alone changes the plan and the screen: ${J([a.at12, a.at7])}`);
  ok(a.unasked[0] === a.at12[0] && a.unasked[1] === a.at12[1], `an EV back at 12 with no input: the plan and the screen of EV 12 within 300 ms: ${J([a.unasked, a.at12])}`);
  ok(c.unasked[0] === c.at7[0] && c.unasked[1] === c.at7[1], `no-aeloop: neither changes: ${J([c.unasked, c.at7])}`);
  ok(a.still[2] === 0 && J(a.still) === J(c.still), `5 s of a still scene: calls, lab time and plans as without the loop: ${J(a.still)}, ${J(c.still)}`);
  {
    const m = run('no-aelock');
    ok(a.assumed === !TAKES.includes(MODEL) && !m.assumed, `the lock is A-AELOCKOLD's on a body before E143 alone: ${a.assumed}, ${m.assumed}`);
    ok(a.s1 === a.at12[0] && a.s1ev === a.s1, `S1 down: the plan stays as the light changes: ${J([a.at12[0], a.s1, a.s1ev])}`);
    ok(a.s1up === a.at7[0], `S1 up: the plan of EV 7: ${a.s1up}, ${a.at7[0]}`);
    ok(m.s1ev === a.at7[0], `no-aelock: the plan follows under S1: ${m.s1ev}, want ${a.at7[0]}`);
  }

  // a window that goes through the frame
  const go = (r) => {
    r.idle(3000);
    r.scene({ preset: 'window', ev: 10, meter: 'frame' });
    r.scene({ layer: { index: 0, speed: 0.5 } }, 100);
  };
  const b = open();
  go(b);
  const from = b.plans.length, cpu = process.cpuUsage().user;
  b.idle(4000);
  const seen = b.plans.slice(from), gaps = seen.slice(1).map(([t], i) => t - seen[i][0]), cost = (process.cpuUsage().user - cpu) / 1000;
  ok(seen.length >= 10 && seen.length <= 16 && Math.min(...gaps) >= 250e6, `a moving light: ${seen.length} plans in 4 s, the least ${Math.min(...gaps) / 1e6} ms apart`);
  ok(new Set(seen.map(([, bv]) => bv)).size >= 4, `the plans follow the window: BVs ${seen.map(([, bv]) => bv)}`);
  b.key('info', 'down', 100); b.key('info', 'up', 1000);
  b.scene({ meter: 'ev' });
  const ev = b.plans.length;
  b.idle(2000);
  ok(b.plans.length === ev, `meter=ev, the window moving: ${b.plans.length - ev} plans without an input`);
  b.scene({ meter: 'frame', layer: { index: 0, speed: 0 } });
  const stop = b.plans.length;
  b.idle(2000);
  ok(b.plans.length === stop, `meter=frame, the window standing: ${b.plans.length - stop} plans without an input`);
  b.scene({ layer: { index: 0, speed: 0.5 } }, 1000);
  b.key('info', 'down', 100); b.key('info', 'up', 0);
  const last = b.screen(), log = structuredClone(b.pl.log), used = b.pl.stand_ins_in_use();
  ok(used.includes('S-AELOOP'), 'the session names S-AELOOP');
  const d = open();
  d.pl.run_replay(log);
  // (E118's inputs come up to 4 us apart in the two before the loop has made a plan, X)
  const i = b.plans.findIndex(([t, ...p], k) => !d.plans[k] || J(p) !== J(d.plans[k].slice(1)) || Math.abs(t - d.plans[k][0]) > (MODEL === 'E118' ? 10000 : 0));
  ok(d.pl.phase === 'running' && d.plans.length === b.plans.length && i < 0, `the replay: ${b.plans.length} plans, ${d.plans.length} replayed, the first different ${i}: ${J([b.plans[i], d.plans[i]])}`);
  ok(d.screen() === last, 'the replay ends with the same figures');
  const e = open('no-aeloop');
  go(e);
  const n = e.plans.length;
  e.idle(4000);
  ok(e.plans.length === n, `no-aeloop: ${e.plans.length - n} plans without an input`);
  return { checks, bad, info: `4 s with the window moving ${Math.round(cost)} ms of CPU, ${seen.length} plans` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { MODEL } = await import('../src/fw/model.mjs'), r = await aeLoopSession();
  console.log(`the live view's AE between inputs (S-AELOOP) on ${MODEL}: ${r.checks - r.bad.length}/${r.checks} (${r.info})`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
