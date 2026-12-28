// The camera's sleep with its RAM kept and its wake (src/lab/suspend.mjs H-SUSPEND, the option sleep on;
// docs/hle-gaps/4.7.md 4.7.71), on E143, E146 and E147:
//   suspendUnits    (no firmware) the words the low-power function goes through (src/dev/suspend.mjs), a word out of its
//                   order refused; the converter's scan (src/dev/adc.mjs): each sense, three channels in a row, its line and
//                   its stop; the two rules that find the wake loop and the cores' halt, on made-up bytes
//   suspendSession  (firmware) on the body of OM_EMU_MODEL, through the Player: left alone the camera sleeps in its session,
//                   the other cores halted, the DRAM in self refresh, no task run while it sleeps; an input that reaches no
//                   pin of the wake loop is refused; a half press wakes it (the loop answers 0), the shooting screen is
//                   back, and a full press then takes a picture, which is on the card; it sleeps again, MENU wakes it,
//                   and the third time the power lever wakes it and powers it off to the last write. Controls: the
//                   mutant no-suspend, which ends the session at the sleep's command (H-SLEEP), and a sleeping camera
//                   left alone for the same time, which does not wake
//   suspendEye      (firmware) the eye at the finder and away after each of two wakes, the first time with no lab time after
//                   the wake: the sensor's driver has the state, the display follows and the session goes on. On E147 the
//                   sensor's start on the way back is the firmware's (no S-EYEWAKE); control there: the mutant
//                   no-eyedriver, where S-EYEWAKE stands in for it and the camera sleeps a second time all the same
//   suspendMany     (firmware) MANY sleeps and wakes in one session, a picture after them: no queue of the kernel's holds
//                   more at the end than after the second wake (H-PRECONTASK). The Fn lever moved while asleep is taken at
//                   the next wake. Control: the mutant no-precontask, whose eighth wake stops at the full queue
//   suspendLimit    (firmware) 300 s asleep: the loop answers 1 and the application powers the camera off; a key does not
//                   start it again, the power lever does
//   suspendReplay   (firmware) the sleep in idle slices under a wall clock of the test's, the wake and a picture; the
//                   session's log replayed gives the same sleep, wake and file
// The timer is brought near its end by the firmware's own setter (0x5041fd0d), as in test_sleep.mjs.
//   node emu/test/test_suspend.mjs [--units]             (OM_EMU_MODEL=E146, E147 for those)
export const SUSPEND_BODIES = ['E146', 'E147'];
const FN_LEVER = 0x02021223;    // EV_CHANGE_LEVER_SW
const TOKEN = (token) => ({ type: 'token', token });

export async function suspendUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { SuspendUnits } = await import('../src/dev/suspend.mjs');
  const { Adc } = await import('../src/dev/adc.mjs');
  const { wakeLoop, sleepHalt } = await import('../src/lab/suspend.mjs');
  const { findRegion, BUS } = await import('../src/core/mem.mjs');
  const { Clock } = await import('../src/dev/timer.mjs');
  const bus = (f) => { try { return f(); } catch (e) { if (e === BUS) return 'BUS'; throw e; } };
  const at = (a) => findRegion(a).dev, r = (a) => bus(() => at(a).read(a, 4, false)), w = (a, v) => bus(() => { at(a).write(a, v, 4, false); return 'ok'; });
  {
    const D = 0x8E100000, C = 0x8E200000, S = 0x8E300018, P = 0x8E4000C0, dev = new SuspendUnits({ stderr: () => {} }, { status: S, dram: D, channels: C, stride: 0x8000, pin: P });
    dev.connect(() => 14);
    const channels = (setup) => [0, 1, 2, 3].flatMap((n) => [[0x320, 0], [0x1b0, setup], [0x320, 1]].map(([o, v]) => [C + n * 0x8000 + o, v]));
    const go = (list) => list.map(([a, v]) => w(a, v)).filter((x) => x !== 'ok').length;
    ok(r(S) === 14 && r(P) === 16 && r(D + 0x940) === 0x7f7f7f7f && r(D + 0x9c0) === 1, `the words at rest: ${[r(S), r(P), r(D + 0x940), r(D + 0x9c0)]}`);
    ok(w(D + 0x544, 16) === 'BUS' && w(S, 0) === 'BUS' && !dev.refresh, 'the self refresh\'s command before its set-up, and a write of the cores\' word: bus errors');
    ok(go([[D + 0xc04, 0x1111], [D + 0x460, 17], ...channels(1), [D + 0x544, 16]]) === 0 && dev.refresh && (r(D + 0x9c0) & 7) === 3, `into self refresh: ${dev.refresh}, mode ${r(D + 0x9c0)}`);
    ok(w(D + 0x460, 0) === 'BUS', 'out of it from the middle: a bus error');
    ok(go([[D + 0x544, 32], ...channels(2049), [D + 0x460, 0], [D + 0xc04, 0]]) === 0 && !dev.refresh && dev.entered === 1 && dev.left === 1 && r(D + 0x9c0) === 1, `and out: ${dev.refresh} ${dev.entered} ${dev.left}`);
  }
  {
    const B = 0x8E500000, v = new Map([[5, 1350], [6, 3716], [7, 536]]), line = [false], clock = new Clock();
    const a = new Adc({ stderr: () => {} }, clock, { drive: () => {}, setLine: (irq, level) => { line[0] = level; } }, { base: B, irq: 319 });
    a.values = (k) => v.get(k) ?? null;
    const start = (n, limits) => [w(B + 0x34, 1), w(B + 0x30, 1), w(B, (0x10000103 | n << 24) >>> 0), w(B + 0x2c, 0x11), ...limits.map((l, i) => w(B + 0x60 + 4 * i, l)), w(B + 0x28, 1)].filter((x) => x !== 'ok').length;
    const stop = () => [w(B + 0x28, 0), r(B + 0x28)].join();
    // sense 1, one channel
    ok(start(8, [0x3000 | 600, 0, 0]) === 0 && r(B + 0x34) === 0 && r(B + 0x6c) === 0 && !line[0], 'sense 1 below its limit: no match');
    v.set(7, 600);
    ok(r(B + 0x34) === 1 && r(B + 0x6c) === 1 && line[0], `... and at it: status ${r(B + 0x34)}, matched ${r(B + 0x6c)}, the line ${line[0]}`);
    ok(stop() === 'ok,0' && w(B + 0x34, 1) === 'ok' && !line[0] && r(B + 0x34) === 0, 'the stop, and 1 written to its status: cleared, the line low');
    // sense 0, three channels in a row: 5, 6 and 7
    ok(start(6, [0x2000 | 1300, 0x2000 | 3700, 0x2000 | 500]) === 0 && r(B + 0x6c) === 0, 'sense 0, three channels at or above their limits: no match');
    v.set(6, 3699);
    ok(r(B + 0x34) === 1 && r(B + 0x6c) === 0x10, `... and the second below its own: bit 4 (${r(B + 0x6c)})`);
    stop(); w(B + 0x34, 1);
    ok(start(0, [0x2001, 0, 0]) === 1 && start(8, [0, 0, 0]) === 1 && w(B + 0x60, 0x12001) === 'BUS', 'no channel, no limit, a second limit: bus errors');
  }
  {
    // `mov d2,d3; exthu d3; cmp a3,d3; beq -10` with its head ten bytes before, and E147's `cmp 65535,d3`
    const win = (cmp) => { const b = new Uint8Array(64).fill(0xCB), end = [0x8B, 0x1F, ...cmp, 0xC8, 0xF6]; b.set(end, 20); return [b, 20 + end.length - 2]; };
    const at1 = win([0xF1, 0x9F]), at2 = win([0xFC, 0xCB, 0xFF, 0xFF, 0, 0]), said = [at1, at2].map(([b, beq]) => { const l = wakeLoop(b); return l.head === beq - 10 && l.out === beq + 2; });
    let none = null;
    try { wakeLoop(new Uint8Array(64)); } catch (e) { none = e.message; }
    ok(said.every(Boolean) && /no wake loop/.test(none ?? ''), `the wake loop's rule: ${said}, without one ${none}`);
    const mask = 0x12345678, img = new Uint8Array(64), body = [0xFC, 0x81, 0x78, 0x56, 0x34, 0x12, 0x80, 8, 3, 0x40, 0x80, 0xCB, 0xCB, 0xCB, 0xCB, 0xCB];
    img.set(body, 9);
    const one = sleepHalt(img, mask);
    img.set(body, 40);
    let two = null;
    try { sleepHalt(img, mask); } catch (e) { two = e.message; }
    ok(one === 9 + 11 && /2 places/.test(two ?? ''), `the cores' halt's rule: ${one}, with two ${two}`);
  }
  return { checks, bad };
}

export async function player(opts, wall = () => performance.now() / 1000) {
  const { loadImage, loadBlock, loadNand, createHash, scpuEnv } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, ...scpuEnv(), wallClock: wall };
  return new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, sleep: 'on', ...opts }, env);
}
export const give = (pl, inp) => { const n = pl.submit({ ...inp }); pl.tick(); return pl.pop_result(n); };
export const key = (pl, id, action) => give(pl, { type: 'key', id, action });
export const wait = (pl, ms) => give(pl, TOKEN(`WAIT:${ms}`));
export async function tools() {
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const SETTER = A(0x5041FD0D);
  return { MODEL,
    soon: (pl, ms = 1000) => pl.session.lab.call(SETTER, { d0: 1, d1: ms }, null, null, 2000000),
    // the pictures on the session's card, name and size
    files: (s) => {
      const v = openVolume((lba, n) => s.storage.card.read(lba, n)), dcim = v.find('DCIM');
      return dcim ? v.list(dcim).filter((d) => d.dir && /^1/.test(d.name)).flatMap((d) => v.list(d)).filter((f) => !f.dir).map((f) => `${f.name} ${f.size}`) : [];
    } };
}
// a full press, held for the exposure, and the wait for its file
export const shoot = (pl) => { for (const [id, action] of [['s1', 'down'], ['s2', 'down']]) key(pl, id, action); wait(pl, 500); key(pl, 's2', 'up'); key(pl, 's1', 'up'); return wait(pl, 2000); };

export async function suspendSession() {
  const bad = [];
  let checks = 0;
  const { MODEL, soon, files } = await tools();
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const pl = await player({});
  try {
    pl.open_session();
    const s = pl.session, { lab } = s, u = s.sleep.suspend, { suspend: dev } = lab.sim.m.devices, cores = lab.sim.m.cores;
    const used = pl.stand_ins_in_use();
    ok(used.includes('H-SUSPEND') && !used.includes('H-SLEEP') && !used.includes('A-SUSPEND-1'), `the stand-ins before a sleep: ${used.filter((x) => /SUSPEND|SLEEP/.test(x))}`);
    soon(pl);
    const r = wait(pl, 3000);
    ok(r?.error === null && pl.phase === 'running' && s.sleeping() && pl.status_doc.asleep === true, `left alone it sleeps in its session: ${pl.phase} ${s.sleeping()} ${pl.error?.message ?? r?.error ?? ''}`);
    if (!s.sleeping()) return { checks, bad };
    ok(dev.refresh && cores.others.every((n) => cores.state(n).halted), `asleep: the DRAM in self refresh ${dev.refresh}, the other cores halted ${cores.others.map((n) => cores.state(n).halted)}`);
    ok(['A-SUSPEND-1', 'A-SUSPEND-2', 'A-SUSPEND-3', 'A-ADC-7'].every((x) => pl.stand_ins_in_use().includes(x)), 'asleep: its assumptions are listed');
    const refused = give(pl, TOKEN('SET:32=0')), t0 = u.asleep.t0;
    ok(/the camera sleeps/.test(refused.error ?? '') && pl.phase === 'running' && s.sleeping(), `an input that is none to a sleeping camera: ${refused.error}`);
    wait(pl, 1000);
    ok(s.sleeping() && u.asleep.t0 === t0 && u.sleeps.length === 0, 'control: left alone it goes on sleeping');
    const down = key(pl, 's1', 'down');
    ok(down.error === null && !s.sleeping() && u.sleeps.length === 1 && u.sleeps[0].answer === 0, `a half press wakes it: ${JSON.stringify(u.sleeps)} ${down.error ?? ''}`);
    ok(!dev.refresh && dev.entered === 1 && dev.left === 1 && u.waits(), `awake: the DRAM out of self refresh (${dev.entered} ${dev.left}), the sleep's task waits for its next command`);
    ok(!pl.stand_ins_in_use().includes('S-EYEWAKE'), 'awake: the eye sensor\'s start is the firmware\'s own');
    key(pl, 's1', 'up');
    wait(pl, 1000);
    ok(lab.state() === 0x108 && files(s).length === 0, `the shooting screen is back: GUI state ${lab.state().toString(16)}, ${files(s)}`);
    const shot = shoot(pl), got = files(s);
    ok(shot.error === null && got.length === 1 && /^P1010001\.JPG [1-9]\d{3,}$/.test(got[0]), `a full press takes a picture: ${got} ${shot.error ?? ''}`);
    soon(pl);
    wait(pl, 3000);
    ok(s.sleeping() && u.sleeps.length === 1, 'it sleeps again');
    // E143's and E146's MENU is on the body's expander, E147's on the A/D converter's key ladder, which its scan watches
    const menu = key(pl, 'menu', 'down');
    ok(menu.error === null && !s.sleeping() && u.sleeps.length === 2, `MENU wakes it: ${menu.error ?? ''} ${JSON.stringify(u.sleeps)}`);
    key(pl, 'menu', 'up');
    wait(pl, 1000);
    soon(pl);
    wait(pl, 3000);
    ok(s.sleeping(), 'and a third time');
    const off = give(pl, { type: 'control', op: 'power', value: 0 });
    ok(off.error === null && pl.phase === 'off' && pl.error === null && u.sleeps.length === 3 && u.sleeps[2].answer === 0, `the power lever wakes it and powers it off: ${pl.phase} ${JSON.stringify(u.sleeps)} ${off.error ?? ''}`);
  } finally { pl.close_session(); }
  const c = await player({ x_mutant: 'no-suspend' });
  try {
    c.open_session();
    ok(c.stand_ins_in_use().includes('H-SLEEP'), 'control no-suspend: H-SLEEP is listed');
    soon(c);
    wait(c, 3000);
    ok(c.phase === 'off' && c.slept?.how === 'sleep', `control no-suspend: the session ends at the sleep (${c.phase} ${JSON.stringify(c.slept)})`);
  } finally { c.close_session(); }
  return { checks, bad };
}

export async function suspendEye() {
  const bad = [];
  let checks = 0;
  const { MODEL, soon } = await tools();
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const sleep = (pl) => { soon(pl); wait(pl, 3000); return !!pl.session?.sleeping(); };
  const wake = (pl) => { const d = key(pl, 's1', 'down'); key(pl, 's1', 'up'); return d.error === null && pl.phase === 'running' && !pl.session.sleeping(); };
  const pl = await player({});
  try {
    pl.open_session();
    for (const k of [1, 2]) {
      ok(sleep(pl) && wake(pl), `sleep and wake ${k}: ${pl.phase} ${pl.error?.message ?? ''}`);
      if (pl.phase !== 'running') return { checks, bad };
      for (const [value, state, device] of [[1, 2, 'evf'], [0, 1, 'tft']]) {
        if (k === 2 || value === 0) wait(pl, 500);
        const r = give(pl, { type: 'switch', id: 'eye', value }), s = pl.session;
        ok(r.error === null && pl.phase === 'running' && s?.eye_sensor?.state() === state && s?.device === device,
          `the eye ${value ? 'at the finder' : 'away'} after wake ${k}: ${r.error ?? ''} ${pl.phase}, the eye word ${s?.eye_sensor?.state()}, the ${s?.device}`);
        if (pl.phase !== 'running') return { checks, bad };
      }
    }
    ok(!pl.stand_ins_in_use().includes('S-EYEWAKE'), 'S-EYEWAKE is not in use');
  } finally { pl.close_session(); }
  if (MODEL !== 'E147') return { checks, bad };
  const c = await player({ x_mutant: 'no-eyedriver' });
  try {
    c.open_session();
    ok(sleep(c) && wake(c) && c.stand_ins_in_use().includes('S-EYEWAKE') && sleep(c), `control no-eyedriver: a second sleep, with S-EYEWAKE: ${c.phase} ${c.error?.message ?? ''}`);
  } finally { c.close_session(); }
  return { checks, bad };
}

// the messages each of CPU 0's kernel queues holds: tsnd_dtq counts them at +52 of the control block (0x500166b9..bd), the
// table kcb[232], the highest id (kcb[60]) +26 (0x500165cd..d0)
export function queued(lab) {
  const { sim, nk } = lab, table = sim.u32(nk.kcb(232)) >>> 0, max = sim.read(nk.kcb(60) + 26, 2), out = new Map();
  if (table === 0) return out;
  for (let q = 1; q <= (max[0] | max[1] << 8); q++) { const cb = sim.u32(nk.kcb(232) + 4 * (q - 1)); if (cb) out.set(q, sim.u32(cb + 52)); }
  return out;
}
const MANY = 10, FULL_AT = 8;
export async function suspendMany() {
  const bad = [];
  let checks = 0;
  const { MODEL, soon, files } = await tools();
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  // the first cycle that does not end awake at the shooting screen, or null. asleep: called in each sleep
  const cycles = (pl, n, asleep = () => {}) => {
    for (let i = 0, k = pl.session.sleep.suspend.sleeps.length + 1; i < n; i++, k++) {
      const { lab, sleep } = pl.session;
      soon(pl);
      wait(pl, 3000);
      const slept = pl.session?.sleeping();
      if (slept) asleep(k);
      const down = key(pl, 's1', 'down');
      key(pl, 's1', 'up');
      wait(pl, 500);
      if (!(slept && pl.phase === 'running' && sleep.suspend.sleeps.length === k && lab.state() === 0x108)) return { k, slept, phase: pl.phase, error: pl.error?.message ?? down.error };
    }
    return null;
  };
  const pl = await player({});
  try {
    pl.open_session();
    const s = pl.session, { lab } = s;
    ok(pl.stand_ins_in_use().includes('H-PRECONTASK'), 'H-PRECONTASK is listed');
    let before = null, lever = null;
    ok(cycles(pl, 2) === null, 'the first two wakes');
    before = queued(lab);
    const failed = cycles(pl, MANY - 2, (k) => {
      if (k !== 4) return;
      const n = lab.uiin_codes.length, r = give(pl, { type: 'switch', id: 'lever', value: 0 });
      wait(pl, 1000);
      lever = { error: r.error, codes: lab.uiin_codes.length - n, asleep: s.sleeping(), n };
    });
    ok(failed === null, `${MANY} sleeps and wakes: ${JSON.stringify(failed)}`);
    if (failed) return { checks, bad };
    const after = queued(lab), grown = [...after].filter(([q, n]) => n > (before.get(q) ?? 0));
    ok(before.size > 50 && grown.length === 0, `the queues of the kernel (${before.size}) that hold more than after the second wake: ${JSON.stringify(grown)}`);
    ok(lever.error === null && lever.codes === 0 && lever.asleep && lab.uiin_codes.slice(lever.n).some(([, c]) => c >>> 0 === FN_LEVER), `the Fn lever while asleep: ${JSON.stringify(lever)}, then ${lab.uiin_codes.slice(lever.n, lever.n + 6).map(([, c]) => (c >>> 0).toString(16))}`);
    const shot = shoot(pl), got = files(s);
    ok(shot.error === null && got.length === 1, `a picture after them: ${got} ${shot.error ?? ''}`);
    ok(!pl.stand_ins_in_use().includes('H-RECPRECON'), 'the picture runs IMG_PRECON\'s init again');
  } finally { pl.close_session(); }
  const c = await player({ x_mutant: 'no-precontask' });
  try {
    c.open_session();
    ok(!c.stand_ins_in_use().includes('H-PRECONTASK'), 'control no-precontask: H-PRECONTASK is listed');
    const failed = cycles(c, MANY);
    ok(failed?.k === FULL_AT && /full queue: queue 43 /.test(failed.error ?? ''), `control no-precontask: wake ${FULL_AT} stops at the full queue: ${JSON.stringify(failed)}`);
  } finally { c.close_session(); }
  return { checks, bad };
}

export async function suspendLimit() {
  const bad = [], { MODEL, soon } = await tools(), pl = await player({});
  try {
    pl.open_session();
    const u = pl.session.sleep.suspend;
    soon(pl);
    wait(pl, 3000);
    const slept = pl.session?.sleeping();
    wait(pl, 301000);
    const s0 = u.sleeps[0];
    if (!(slept && pl.phase === 'off' && pl.error === null && s0?.answer === 1 && Math.abs(s0.ms - 300000) < 1000)) bad.push(`${MODEL}: 300 s asleep: ${slept} ${pl.phase} ${JSON.stringify(u.sleeps)} ${pl.error?.message ?? ''}`);
    const press = key(pl, 's1', 'down');
    if (!(pl.own_off?.reason === 'DEEP_SLEEP' && pl.slept === null && /no session/.test(press.error ?? '') && pl.phase === 'off')) bad.push(`${MODEL}: a key after it starts nothing: ${pl.own_off?.reason} ${JSON.stringify(pl.slept)} ${pl.phase} ${press.error}`);
    give(pl, { type: 'control', op: 'power', value: 1 });
    if (pl.phase !== 'running') bad.push(`${MODEL}: the power lever starts it: ${pl.phase} ${pl.error?.message ?? ''}`);
    return { checks: 3, bad };
  } finally { pl.close_session(); }
}

export async function suspendReplay() {
  const bad = [];
  let checks = 0, wall = 0;
  const { MODEL, soon, files } = await tools();
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const pl = await player({ idle: 'wall' }, () => wall);
  let entries, first;
  const seen = (p) => ({ sleeps: p.session?.sleep.suspend.sleeps.map(({ t0, ms, answer }) => ({ t0, ms: Math.round(ms), answer })), files: p.session ? files(p.session) : null });
  try {
    pl.open_session();
    soon(pl);
    for (let k = 0; k < 60; k++) { wall += 0.05; pl.tick(); }
    ok(pl.phase === 'running' && pl.session?.sleeping(), `in idle slices: asleep (${pl.phase} ${pl.error?.message ?? ''})`);
    key(pl, 's1', 'down'); key(pl, 's1', 'up');
    for (let k = 0; k < 20; k++) { wall += 0.05; pl.tick(); }
    shoot(pl);
    first = seen(pl);
    ok(first.sleeps?.length === 1 && first.files?.length === 1, `the wake and a picture: ${JSON.stringify(first)} ${pl.error?.message ?? ''}`);
    entries = pl.log.map((e) => JSON.parse(JSON.stringify(e)));
  } finally { pl.close_session(); }
  const r = await player({});
  try {
    r.open_session();
    soon(r);
    r.replaying = true;
    r.run_replay(entries);
    const again = seen(r);
    ok(r.error === null && JSON.stringify(again.files) === JSON.stringify(first.files) && again.sleeps?.length === 1 && Math.abs(again.sleeps[0].t0 - first.sleeps[0].t0) < 50e6 && Math.abs(again.sleeps[0].ms - first.sleeps[0].ms) < 100, `its replay: ${JSON.stringify(again)}, the session ${JSON.stringify(first)} ${r.error?.message ?? ''}`);
  } finally { r.close_session(); }
  return { checks, bad };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const runs = [['the sleep\'s units', suspendUnits]];
  if (!process.argv.includes('--units')) {
    const { MODEL } = await import('../src/fw/model.mjs');
    runs.push([`the sleep and its wake on ${MODEL}`, suspendSession], [`the eye after a wake on ${MODEL}`, suspendEye], [`many sleeps on ${MODEL}`, suspendMany], [`300 s asleep on ${MODEL}`, suspendLimit], ...(MODEL === 'E143' ? [['its replay', suspendReplay]] : []));
  }
  let failed = 0;
  for (const [name, f] of runs) {
    const r = await f();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
