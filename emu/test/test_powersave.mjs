// The camera's other power timers, by its own code (--sleep on, H-TTIMER; docs/hle-gaps/4.7.md 4.7.77), on E143, E146 and
// E147. Timer 1 is the sleep's (setting 32, seconds), timer 0 the power-off's (setting 115, minutes), timer 31 the
// dimming's (setting 161, seconds). Each session runs lab time, no clock of the computer:
//   batterySession  on a pack: timer 1 at 60 s, timer 0 stopped, and asleep after it; setting 32 at 0 stops both: awake
//                   and no event in 100 s
//   suppliedSession on a charger: at the plug timer 1 stops and timer 0 has setting 115; awake after setting 32's 60 s,
//                   off by itself at timer 0's end, which is no sleep. E147 stops both: its application sets item
//                   15328 at the plug (0x50acf23c), with which settings 32 and 115 read 0. Unplugged the two are back. Setting 32 at 0 before
//                   the plug stops both; changed on the supply, a second listener (E143 0x50af5e44) sets timer 0 again
//   dimSession      setting 161 at 8 s: the timer's event 8 s after the key, E143's brightness call (0x50421a6b) with 1
//                   then and with 0 at the next key (0x50424f4c); control: at 255 no event
//   node emu/test/test_powersave.mjs     (OM_EMU_MODEL=E146, E147 for those; exit 1 on a failure)
const SLEEP_S = 32, OFF_MIN = 115, DIM_S = 161, EV_OFF = 0x03000000, EV_SLEEP = 0x03000001, EV_DIM = 0x0300001F;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const J = JSON.stringify;

async function open(opts) {
  const { openSession } = await import('../host/session.mjs');
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { MODULE_EVENT_PUBLISH } = await import('../src/lab/camapp.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', out: null, battery: '60', sleep: 'on', ...opts, say: () => {} });
  const lab = s.player.session.lab, timers = {}, events = [], now = () => lab.lab_time() / 1e9;
  // the timer module's setter {timer, ms}, 0 to stop one, and what the module publishes (as test_sleep.mjs)
  lab.observe_too(A(0x5041FD0D), (l, r) => { timers[r.d0 & 0xFF] = r.d1 >>> 0; }, 'obs-test-timers');
  lab.observe_too(MODULE_EVENT_PUBLISH - 0xD, (l, r) => { const e = r.d0 >>> 0; if ([EV_OFF, EV_SLEEP, EV_DIM].includes(e)) events.push([e, now()]); }, 'obs-test-events');
  const step = (tok) => { const r = s.step(tok); if (!r.ok) throw new Error(`${tok}: ${r.error}`); return r; };
  const run = (...toks) => toks.map(step).at(-1);
  return { MODEL, s, lab, run, now, timers, events, of: (e) => events.filter(([x]) => x === e), awake: () => s.player.phase === 'running' && !s.player.session.sleep?.suspend?.asleep };
}

export async function batterySession() {
  const t = tester(), { ok } = t;
  let x = await open();
  x.run('wait:3000', `SET:${SLEEP_S}=0`, `SET:${SLEEP_S}=60`, 'info');
  ok(x.timers[1] === 60000 && x.timers[0] === 0, `${x.MODEL}, a pack: timer 1 ${x.timers[1]} ms, timer 0 ${x.timers[0]}`);
  x.run('wait:58000');
  ok(x.awake() && x.of(EV_SLEEP).length === 0, `${x.MODEL}: awake before its end`);
  x.run('wait:4000');
  ok(!x.awake() && x.of(EV_SLEEP).length === 1 && x.of(EV_OFF).length === 0, `${x.MODEL}: asleep after it: awake ${x.awake()}, events ${J(x.events)}`);
  x.s.close();
  x = await open();
  x.run('wait:3000', 'info', `SET:${SLEEP_S}=0`, 'info', 'wait:100000');
  ok(x.awake() && x.timers[1] === 0 && x.timers[0] === 0 && x.of(EV_SLEEP).length + x.of(EV_OFF).length === 0, `${x.MODEL}, setting 32 at 0: awake ${x.awake()}, timers ${J(x.timers)}, events ${J(x.events)}`);
  x.s.close();
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

// to the camera's own power-off, {at: its lab time, the events' last}, at most `limit` seconds on
function until(x, limit) {
  let r = null;
  for (let k = 0; k < limit / 5 && x.s.player.phase === 'running'; k++) r = x.run('wait:5000');
  return r;
}
export async function suppliedSession() {
  const t = tester(), { ok } = t, usb = { usb: 'charger' };
  let x = await open(usb);
  const fed = x.MODEL === 'E147' ? 0 : 300000;            // timer 0 on the supply
  x.run('wait:3000', `SET:${SLEEP_S}=0`, `SET:${SLEEP_S}=60`, `SET:${OFF_MIN}=5`, 'info');
  ok(x.timers[1] === 60000 && x.timers[0] === 0, `${x.MODEL}, not plugged in: timers ${J(x.timers)}`);
  x.run('usb:plug', 'wait:2000');
  ok(x.timers[1] === 0 && x.timers[0] === fed, `${x.MODEL}: at the plug timer 1 stops and timer 0 has ${fed} ms: ${J(x.timers)}`);
  const from = x.now();
  x.run('info', 'wait:120000');
  ok(x.awake() && x.of(EV_SLEEP).length === 0, `${x.MODEL}: on the supply it does not sleep`);
  const r = until(x, 200), [, at] = x.of(EV_OFF)[0] ?? [];
  if (fed) ok(x.s.player.phase === 'off' && at - from > 299 && at - from < 302 && r.own_off?.reason === 'FORCE' && !r.sleep && !x.s.player.slept, `${x.MODEL}: off at timer 0's end, ${at - from} s after the key: ${x.s.player.phase}, ${J(r.own_off)}, sleep ${J(r.sleep)}`);
  else ok(x.awake() && at === undefined, `${x.MODEL}: nor does it go off: ${x.s.player.phase}, ${J(x.events)}`);
  x.s.close();
  x = await open(usb);
  x.run(`SET:${SLEEP_S}=60`, 'usb:plug', 'wait:2000', 'usb:unplug', 'wait:2000');
  ok(x.timers[1] === 60000 && x.timers[0] === 0, `${x.MODEL}: unplugged: ${J(x.timers)}`);
  x.run('wait:62000');
  ok(!x.awake(), `${x.MODEL}: ... and it sleeps`);
  x.s.close();
  x = await open(usb);
  x.run('wait:3000', `SET:${SLEEP_S}=0`, `SET:${OFF_MIN}=5`, 'usb:plug', 'wait:2000', 'info', 'wait:70000');
  ok(x.awake() && x.timers[1] === 0 && x.timers[0] === 0 && x.of(EV_OFF).length === 0, `${x.MODEL}, setting 32 at 0 before the plug: awake ${x.awake()}, ${J(x.timers)}, ${J(x.events)}`);
  x.s.close();
  x = await open(usb);
  x.run(`SET:${OFF_MIN}=5`, 'usb:plug', 'wait:2000', `SET:${SLEEP_S}=0`);
  ok(x.timers[1] === 0 && x.timers[0] === fed, `${x.MODEL}, setting 32 at 0 on the supply: ${J(x.timers)}`);
  x.s.close();
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

const BRIGHTNESS = 0x50421A6B;                            // E143's: d0 1 the dimmed level, 0 the setting's
export async function dimSession() {
  const t = tester(), { ok } = t;
  const x = await open(), bright = [];
  if (x.MODEL === 'E143') x.lab.observe_too(BRIGHTNESS, (l, r) => bright.push(r.d0), 'obs-test-bright');
  x.run('wait:3000', `SET:${DIM_S}=8`);
  const from = x.now();
  x.run('info', 'wait:9000');
  const [, at] = x.of(EV_DIM)[0] ?? [];
  ok(at - from > 7.9 && at - from < 8.6 && x.of(EV_DIM).length === 1, `${x.MODEL}: the dimming's event ${at - from} s after the key`);
  if (x.MODEL === 'E143') {
    const dim = bright.at(-1), n = bright.length;
    x.run('info');
    ok(dim === 1 && bright[n] === 0 && !bright.slice(n).includes(1), `E143: the brightness call's 1 at the event, 0 at the next key: ${dim}, ${bright.slice(n)}`);
  }
  const n = x.of(EV_DIM).length;
  x.run(`SET:${DIM_S}=255`, 'info', 'wait:12000');
  ok(x.of(EV_DIM).length === n && x.awake(), `${x.MODEL}, control: at 255 no event: ${J(x.events)}`);
  x.s.close();
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  let bad = 0;
  for (const [name, fn] of [['on a pack', batterySession], ['on a charger', suppliedSession], ['the dimming', dimSession]]) {
    const r = await fn();
    console.log(`the power timers, ${name} (${process.env.OM_EMU_MODEL ?? 'E143'}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
