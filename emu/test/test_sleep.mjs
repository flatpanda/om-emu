// The camera's own sleep (src/lab/sleep.mjs H-TTIMER and H-SLEEP, the option sleep on; camapp.mjs S-LONGTIMER and
// H-AWAKE; docs/hle-gaps/4.7.md 4.7.59), on E143, E146 and E147. H-SLEEP ends the session at the sleep's command; since
// H-SUSPEND (test_suspend.mjs, 4.7.71) that is what a session without the other cores does, here by the mutant no-suspend:
//   sleepSession  (firmware) on the body of OM_EMU_MODEL, through the Player. With sleep on: the firmware's own timer
//                 task publishes the start's 3 s and 1 s timers (0x03010033, 0x03010032); a key sets the sleep's timer
//                 (class 1, number 1) to MODE_SLEEP's 60 s, again at the next key, so a timer about to run out
//                 does not; left alone the camera sleeps by the sleep's command, after an S1 and from a start without a
//                 key; the status says so, a WAIT is refused with the reason, a key wakes it as a new session and
//                 its release does nothing; MODE_SLEEP 0 stops the timer for good. The timer is brought near its end by the
//                 firmware's own setter (0x5041fd0d with fewer ms), since a minute of lab time takes a minute and more.
//                 Control: sleep off, the same timer: the event is withheld, the camera awake, H-AWAKE listed; and the
//                 event S-LONGTIMER gave it before 2026-12-24, 0x03010001, published by hand with sleep on, does nothing;
//                 and with an empty battery (S-BATTERY, OM_BATTERY=empty) the end after an S1 is the followed power-off
//                 to its last write instead (docs/hle-gaps/4.7.md 4.7.62)
//   sleepReplay   (firmware) the same in idle slices under a wall clock of the test's: the session log's internal
//                 entry, whose --replay ends the session at the same lab time; its control: the log replayed with
//                 sleep off fails there, awake
//   node emu/test/test_sleep.mjs             (OM_EMU_MODEL=E146, E147 for those)
//   node emu/test/test_sleep.mjs --minute    the timer left as MODE_SLEEP sets it: s1, then 62 s of lab time
export const SLEEP_BODIES = ['E146', 'E147'];
const TOKEN = (token) => ({ type: 'token', token });

async function player(opts, wall = () => performance.now() / 1000, env2 = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: wall, ...env2 };
  return new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(opts.sleep === 'on' ? { x_mutant: 'no-suspend' } : {}), ...opts }, env);
}
// one input through the Player's loop, its result
function give(pl, inp) {
  const n = pl.submit({ ...inp });
  pl.tick();
  return pl.pop_result(n);
}
const press = (pl, id) => [give(pl, { type: 'key', id, action: 'down' }), give(pl, TOKEN('WAIT:100')), give(pl, { type: 'key', id, action: 'up' })];
const wait = (pl, ms) => { let r = null; for (let k = 0; k < ms / 50 && pl.session !== null; k++) r = give(pl, TOKEN('WAIT:50')); return r; };

async function tools() {
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { MODULE_EVENT_PUBLISH } = await import('../src/lab/camapp.mjs');
  const SETTER = A(0x5041FD0D);
  // the sleep's timer set by the firmware's setter, and what the application sets it to, and every event the module publishes
  const watch = (pl) => {
    const lab = pl.session.lab, seen = { timer: [], events: [] };
    lab.observe(SETTER, (l, r) => { if ((r.d0 & 0xFF) === 1) seen.timer.push(r.d1 >>> 0); }, 'obs-test-sleep-timer');
    // (the publisher the timer module calls lies right before the one S-LONGTIMER uses: E143 0x50025088)
    lab.observe(MODULE_EVENT_PUBLISH - 0xD, (l, r) => { if ((r.d0 >>> 24) === 3) seen.events.push(r.d0 >>> 0); }, 'obs-test-events');
    return seen;
  };
  const soon = (pl, ms) => pl.session.lab.call(SETTER, { d0: 1, d1: ms }, null, null, 2000000);
  const publish = (pl, event) => { pl.session.lab.call(MODULE_EVENT_PUBLISH, { d0: event, d1: 0 }, null, null, 50000000); pl.session.settle('the test\'s event'); };
  return { MODEL, watch, soon, publish };
}

export async function sleepSession() {
  const bad = [];
  let checks = 0;
  const { MODEL, watch, soon, publish } = await tools();
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const pl = await player({ sleep: 'on' });
  try {
    pl.open_session();
    let seen = watch(pl);
    const used = pl.stand_ins_in_use();
    ok(['H-TTIMER', 'H-SLEEP'].every((x) => used.includes(x)) && !used.includes('S-LONGTIMER') && !used.includes('H-AWAKE'), `sleep on: the stand-ins ${used.filter((x) => /TTIMER|SLEEP|LONGTIMER|AWAKE/.test(x))}`);
    press(pl, 's1');
    ok(seen.timer.at(-1) === 60000, `a key sets the sleep's timer to MODE_SLEEP's 60 s: ${seen.timer}`);
    wait(pl, 3500);
    publish(pl, 0x03010001);
    wait(pl, 1000);
    ok(pl.phase === 'running' && pl.session !== null, `control: the event the lab gave the sleep's timer before, 0x03010001: awake (${pl.phase})`);
    soon(pl, 1500);
    wait(pl, 1000);
    press(pl, 's1');
    const again = seen.timer.at(-1);
    wait(pl, 1500);
    ok(again === 60000 && pl.session !== null && !seen.events.includes(0x03000001), `a key before the end sets it to 60 s again (${again}) and the camera stays awake (${pl.phase})`);
    // the sleep's command: the battery level the later inits set is not 0 (S-BATTERY)
    soon(pl, 1000);
    const end = wait(pl, 3000), rec = pl.log.at(-1).record;
    ok(seen.events.at(-1) === 0x03000001 && end?.error === null && pl.phase === 'off' && pl.error === null, `left alone: the sleep's event ${seen.events.at(-1)?.toString(16)}, the camera off (${pl.phase} ${pl.error?.message ?? ''})`);
    ok(pl.slept?.how === 'sleep' && pl.slept.after_s === 60 && rec.sleep?.how === 'sleep' && pl.status_doc.slept?.text.includes('switched itself off'), `reported as the camera's own: ${JSON.stringify([pl.slept, rec.sleep])}`);
    const off = end?.record ?? {};
    ok(off.sleep?.setting === 60, `its result says so too: ${JSON.stringify(off.sleep)}`);
    const no = give(pl, TOKEN('WAIT:50'));
    ok(/switched itself off .*press a key/.test(no.error ?? ''), `a wait while it is off: ${no.error}`);
    give(pl, { type: 'key', id: 's1', action: 'down' });
    const woke = pl.log.at(-1).input;
    ok(pl.phase === 'running' && pl.slept === null && woke.op === 'power' && woke.woken_by === 's1', `a key wakes it as a new session: ${pl.phase} ${JSON.stringify(woke)}`);
    const n0 = pl.log_count, up = give(pl, { type: 'key', id: 's1', action: 'up' });
    ok(up.error === null && pl.log_count === n0, `the release of that press runs nothing: ${JSON.stringify(up)}`);
    // the sleep proper, from a start without a key
    seen = watch(pl);
    soon(pl, 3500);
    wait(pl, 6000);
    ok(seen.events.includes(0x03010033) && seen.events.includes(0x03010032), `the start's 3 s and 1 s timers run out in the firmware's own task: ${seen.events.map((e) => e.toString(16))}`);
    ok(pl.phase === 'off' && pl.error === null && pl.slept?.how === 'sleep', `without a key: the sleep's command (${pl.phase}, ${JSON.stringify(pl.slept)} ${pl.error?.message ?? ''})`);
    // LV is a key too; the eye sensor's input is none
    const look = [give(pl, { type: 'switch', id: 'eye', value: 1 }).error, give(pl, { type: 'key', id: 'lv', action: 'down' }).error];
    ok(/no session/.test(look[0] ?? '') && look[1] === null && pl.phase === 'running' && pl.log.at(-1).input.woken_by === 'lv' && pl.session.device === 'tft', `LV wakes it too: ${JSON.stringify(look)} (${pl.phase}, ${JSON.stringify(pl.log.at(-1).input)})`);
    // MODE_SLEEP off
    seen = watch(pl);
    give(pl, TOKEN('SET:32=0'));
    press(pl, 'info');
    press(pl, 's1');
    wait(pl, 1000);
    ok(seen.timer.length > 0 && seen.timer.every((ms) => ms === 0) && pl.phase === 'running', `MODE_SLEEP 0 stops the timer and no key sets it again: ${seen.timer} (${pl.phase})`);
  } finally { pl.close_session(); }
  // the empty battery: the application's shutDown instead
  const e = await player({ sleep: 'on' }, undefined, { battery: 'empty' });
  try {
    e.open_session();
    press(e, 's1');
    wait(e, 1000);
    soon(e, 1000);
    wait(e, 3000);
    ok(e.phase === 'off' && e.error === null && e.slept?.how === 'power off', `control, an empty battery: the power-off (${e.phase}, ${JSON.stringify(e.slept)} ${e.error?.message ?? ''})`);
  } finally { e.close_session(); }
  // the default: awake
  const c = await player({});
  try {
    c.open_session();
    const before = c.stand_ins_in_use();
    soon(c, 1000);
    wait(c, 2500);
    const used = c.stand_ins_in_use();
    ok(c.phase === 'running' && c.session.camapp.kept_awake === 1 && !before.includes('H-AWAKE') && used.includes('H-AWAKE') && used.includes('S-LONGTIMER') && !used.includes('H-TTIMER'),
      `sleep off, the default: the timer's end withheld, awake (${c.phase}, ${c.session?.camapp.kept_awake} withheld, ${used.filter((x) => /TTIMER|SLEEP|LONGTIMER|AWAKE/.test(x))})`);
  } finally { c.close_session(); }
  return { checks, bad };
}

export async function sleepReplay() {
  const bad = [];
  let checks = 0;
  const { MODEL, soon } = await tools();
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  let wall = 0;
  const pl = await player({ sleep: 'on', idle: 'wall' }, () => wall);
  let entries, last;
  try {
    pl.open_session();
    soon(pl, SOON);
    for (let k = 0; k < 100 && pl.session !== null; k++) { wall += 0.05; pl.tick(); }
    last = pl.log.at(-1);
    ok(pl.phase === 'off' && pl.slept?.how === 'sleep' && last.input.type === 'internal' && last.input.what === 'sleep', `in idle slices: ${pl.phase}, ${JSON.stringify([pl.slept, last?.input])}`);
    entries = pl.log.map((e) => JSON.parse(JSON.stringify(e)));
  } finally { pl.close_session(); }
  const again = async (sleep) => {
    const r = await player({ sleep });
    try {
      r.open_session();
      soon(r, SOON);
      r.replaying = true;
      r.run_replay(entries);
      return { error: r.error?.message ?? null, open: r.session !== null, slept: r.slept, lab_ns: r.log.at(-1)?.lab_ns };
    } finally { r.close_session(); }
  };
  const same = await again('on'), off = await again('off');
  ok(same.error === null && !same.open && same.slept?.how === 'sleep' && Math.abs(same.lab_ns - last.lab_ns) < 50e6, `its replay sleeps there too: ${JSON.stringify(same)}, the session at ${last.lab_ns}`);
  ok(/slept there in the session, and is awake here/.test(off.error ?? ''), `control: with sleep off: ${off.error}`);
  return { checks, bad };
}
const SOON = 1000;

// the whole minute, by hand: MODE_SLEEP's own 60 s after s1
export async function sleepMinute() {
  const { MODEL, watch } = await tools(), pl = await player({ sleep: 'on' });
  try {
    pl.open_session();
    const seen = watch(pl);
    press(pl, 's1');
    const t0 = pl.session.lab.lab_time();
    wait(pl, 62000);
    const at = pl.log.at(-1).record.sleep;
    const good = pl.phase === 'off' && pl.error === null && at && at.lab_ns - t0 > 59e9 && at.lab_ns - t0 < 62e9;
    return { checks: 1, bad: good ? [] : [`${MODEL}: ${pl.phase} ${pl.error?.message ?? ''}`], said: `${JSON.stringify(at)}, ${at ? ((at.lab_ns - t0) / 1e9).toFixed(3) : '-'} s after s1's release; events ${seen.events.map((e) => e.toString(16))}` };
  } finally { pl.close_session(); }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const runs = process.argv.includes('--minute') ? [['the whole minute', sleepMinute]] : [['the camera\'s own sleep', sleepSession], ...(MODEL === 'E143' ? [['its replay', sleepReplay]] : [])];
  let failed = 0;
  for (const [name, f] of runs) {
    const r = await f();
    console.log(`${name} on ${MODEL}: ${r.checks - r.bad.length}/${r.checks}${r.said ? ` (${r.said})` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
