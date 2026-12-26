// The power-off to the supply cut and the camera's sleep (docs/hle-gaps/4.7.md 4.7.63), on E144 or E148, the bodies of
// src/fw/models.mjs power_to_cut and sleeps (OM_EMU_MODEL; the default E148). E143's, E146's and E147's sleep:
// test_sleep.mjs. With the option sleep on:
//     sleepWake   the sleep timer runs out: the application turns its screens off and asks for the standby; the camera
//                 sleeps in lab time, a key wakes it to the shooting screen, and MENU then opens the menu
//     sleepLimit  no input until the standby's time limit: the application powers the camera off, down to the supply cut;
//                 the session is off and a restart starts the camera again
// and without it, the default:
//     awake       the sleep timer runs out and the camera stays awake (H-AWAKE)
//     leverOff    the power lever's off reaches the supply cut, with and without S-NVRAM
// The timer is the one the application sets itself; the tests bring its due time forward, as they do the
// standby's limit, so that they need not run a minute and five minutes of lab time.
// Run alone: OM_EMU_MODEL=E148 node emu/test/test_standby.mjs (exit 1 on a failed check).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.OM_EMU_MODEL ??= 'E148';

const SLEEP_TIMER = 0x03000001, SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', MENU = /^SS_MENU\//;
const TIMER_MS = 100, LIMIT_MS = 300;
const bad = [];
let checks = 0;
const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };

const { openSession } = await import('../host/session.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-sleep-'));
let n = 0;
async function session(name, nvram, f, sleep = 'off') {
  const say = [], k = n++;
  const rs = await openSession({ model: process.env.OM_EMU_MODEL, settle: 1500, sleep, nvram: nvram ? path.join(dir, `${k}.json`) : null, out: path.join(dir, `out${k}`), say: (x) => say.push(x) });
  const lab = () => rs.player.session.lab, app = () => rs.player.session.camapp;
  const step = (t) => {
    const r = rs.step(t);
    ok(r.ok, `${name}: ${t}: ${String(r.error).slice(0, 500)}`);
    return r;
  };
  // (on E144 and E148 the application sets it once a menu has been open, not at the start, X)
  const due = () => {
    step('menu'); step('menu');
    const at = app().long_timers.get(SLEEP_TIMER);
    ok(at > lab().lab_time(), `${name}: the application set its sleep timer (due ${at})`);
    app().long_timers.set(SLEEP_TIMER, lab().lab_time() + TIMER_MS * 1e6);
  };
  try { await f({ rs, step, due, lab, app, say }); } catch (e) { ok(false, `${name}: ${String(e.stack).slice(0, 700)}`); }
}
const cutOf = (name, r) => ok(r.phase === 'off' && r.supply_cut?.errlog.length === 0 && r.supply_cut.lab_ns[1] > r.supply_cut.lab_ns[0], `${name}: the power-off reached the supply cut: phase ${r.phase}, ${JSON.stringify(r.supply_cut ?? null)}`);

async function sleepWake() {
  await session('sleepWake', true, async ({ rs, step, due, app }) => {
    due();
    const w = step('wait:1000'), sleep = app().sleeper, limit = sleep.asleep?.limit_ms;
    ok(sleep.asleep && limit === 300000 && sleep.fills === 3 && w.phase === 'running', `sleepWake: asleep ${JSON.stringify(sleep.asleep)}, ${sleep.fills} fills, phase ${w.phase}`);
    const used = rs.player.stand_ins_in_use();
    ok(['S-STANDBY', 'A-STANDBY-1', 'S-SLEEPFILL', 'S-PORTEXP', 'H-PORTEXPTASK', 'S-SMBCHARGER'].every((x) => used.includes(x)), `sleepWake: stand-ins in use: ${used.join(' ')}`);
    step('ok');
    const r = step('wait:1000'), [s] = sleep.sleeps;
    ok(!sleep.asleep && sleep.sleeps.length === 1 && s.answer === 0 && s.ms > 500, `sleepWake: woken by the key: ${JSON.stringify(sleep.sleeps)}`);
    ok(r.gui === SHOOTING, `sleepWake: the shooting screen after the wake: ${r.gui}`);
    const m = step('menu');
    ok(MENU.test(m.gui), `sleepWake: MENU opens the menu after the wake: ${m.gui}`);
  }, 'on');
}
async function sleepLimit() {
  await session('sleepLimit', true, async ({ step, due, lab, app, say }) => {
    due();
    step('wait:1000');
    app().sleeper.asleep.due = lab().lab_time() + LIMIT_MS * 1e6;
    const r = step('wait:1500');
    cutOf('sleepLimit', r);
    ok(r.supply_cut?.why && say.some((x) => x.includes('powered itself off')), `sleepLimit: the record says why: ${JSON.stringify(r.supply_cut)}; ${say.slice(-3).join(' / ')}`);
    const on = step('restart');
    ok(on.phase === 'running' && on.gui === SHOOTING, `sleepLimit: a restart starts the camera: ${on.phase} ${on.gui}`);
  }, 'on');
}
async function leverOff(nvram) {
  const name = `leverOff${nvram ? '' : ' without S-NVRAM'}`;
  await session(name, nvram, async ({ step }) => cutOf(name, step('power:off')));
}
async function awake() {
  await session('awake', false, async ({ rs, step, due, lab, app }) => {
    due();
    const e0 = new Set(lab().kernel.errors.map(([c]) => c)), r = step('wait:1000'), used = rs.player.stand_ins_in_use();
    ok(!app().sleeper && app().kept_awake === 1 && r.phase === 'running' && r.gui === SHOOTING && !app().long_timers.has(SLEEP_TIMER), `awake: the timer ran out and the camera stays on: ${r.phase} ${r.gui}, ${app().kept_awake} withheld`);
    ok(used.includes('H-AWAKE') && !used.includes('S-STANDBY'), `awake: stand-ins in use: ${used.join(' ')}`);
    ok(lab().kernel.errors.every(([c]) => e0.has(c)), 'awake: no new error code logged');
  });
}

try {
  await sleepWake(); await sleepLimit(); await awake(); await leverOff(true); await leverOff(false);
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log(`${process.env.OM_EMU_MODEL} power-off to the supply cut and sleep: ${checks - bad.length}/${checks}`);
bad.forEach((x) => console.log('  ', x));
process.exit(bad.length ? 1 : 0);
