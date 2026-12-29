// The camera's temperatures and what it does about them (src/lab/heat.mjs, src/lab/temperature.mjs,
// src/fw/facts-power.mjs; docs/hle-gaps/4.7.md 4.7.77):
//   heatUnits     (no firmware) the options' forms and the ones refused; a temperature that rises by lab time; the
//                 reading of a made-up table, its ends held, and of raw=N
//   heatFacts     (every body's main block that is there) the module, its two words, the BC commands' handlers and the
//                 thermistor's table by rule: E143's places, 25 C at 2048 on E143, E146 and E147; a table with one row
//                 changed is refused
//   levelSession  (E143, E146, E147; the body of OM_EMU_MODEL) readings of the camera's sensor: 2048 no event; 694 the
//                 attention, no event; 693 the warning's event, at the second alike sample and not at the first, and the
//                 screen's orange mark; 800 no event, the mark stays; 842 the normal state's event and the first picture
//                 again; the pack at 1219 the warning; a sensor that reads open (3935) changes nothing; at 0 the module
//                 stops measuring. E147: its second sensor at 744, 625 and 615 alone
//   lockSession   (likewise) a movie goes on through the warning, and nothing powers the camera off there; 685 locks: the
//                 movie ends and is on the card, the message is on the screen, the application powers off 8 s later, which
//                 the session says was the heat; started again too hot it shows the message and goes off, at 800 it
//                 starts with the mark, at 842 as ever. The kept state is in a settings file of the test's own. Cooled
//                 between the lock and the power-off it goes off all the same, by the heat, and a restart runs
//   sleepSession  (likewise) asleep the module does not measure, awake it does again; an empty pack's power-off by the
//                 sleep timer stays the sleep's
//   compSession   (likewise) Live Composite: a press prepares, the next one starts the series. Between the two the module
//                 watches for 15 C either way: from 25 to 45 C the event 0x041d0001 comes once and the next press
//                 prepares again, to 35 C it starts the series
//   replaySession (likewise) a session's log with the heat inputs replays to the same states, events and pictures at the
//                 same lab times; control: the log with its hottest input left out does not lock
//   askSession    (likewise) the IS controller's model asked in the driver's own way (OM_IS_MCU=native) gives the same
//                 states; without S-CAMTEMP's answer (the mutant no-camtemp) the driver's 0x8206, asked again ten times
//                 a second, no state; a picture taken with the module at 25 C and at 40 C is
//                 the one without it but for two words of its maker note, the degrees (0 without the module)
//   refusals      (and E144) where nothing would read a temperature: the body, the application, and for the pack's a
//                 session without --battery, --usb charger and --heat
//   node emu/test/test_heat.mjs [units,facts,levels,lock,sleep,comp,replay,ask,refusals]     (exit 1 on a failure)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
const J = JSON.stringify;

export async function heatUnits() {
  const t = tester(), { ok } = t;
  const { Temperature, temperatureOf } = await import('../src/lab/temperature.mjs');
  for (const [text, want] of [['25', { deg: 25, rate: 0 }], [25, { deg: 25, rate: 0 }], ['-5.5:2', { deg: -5.5, rate: 2 }], ['60:-1.5', { deg: 60, rate: -1.5 }], ['raw=693', { raw: 693, rate: 0 }], ['raw=0', { raw: 0, rate: 0 }]]) {
    ok(J(temperatureOf(text)) === J(want), `${text}: ${J(temperatureOf(text))}`);
  }
  for (const text of ['', 'hot', '126', '-41', 'raw=4096', 'raw=', '25:', '1e2', '25C']) ok(/degrees Celsius/.test(thrown(() => temperatureOf(text)) ?? ''), `${J(text)} is refused`);
  // (the table's readings fall as the degrees rise)
  const pairs = () => [[20, 3000], [21, 2000], [22, 1500]], S = 1e9;
  const x = new Temperature('20:6', pairs);
  ok(J([0, 5, 10, 20, 600].map((s) => x.reading((100 + s) * S))) === J([3000, 2500, 2000, 1500, 1500]), `6 degrees a minute from its first use on, its end held: ${[0, 5, 10, 20, 600].map((s) => x.reading((100 + s) * S))}`);
  x.set('raw=7', 900 * S);
  ok(x.reading(901 * S) === 7 && x.status(901 * S).raw === 7, 'raw=7 reads 7');
  x.set('19', 902 * S);
  ok(x.reading(2000 * S) === 3000, 'colder than the table: its first reading');
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

// the bodies whose image has the module in the form the rule reads (docs/hle-gaps/4.7.md 4.7.77 lists the others)
const MODULES = ['E125', 'E134', 'E137', 'E139', 'E143', 'E144', 'E146', 'E147', 'E148'];
// a body's main code block in unpacked/, or null
function mainBlock(model) {
  const dir = new URL(`../../unpacked/${model}/`, import.meta.url).pathname;
  let f;
  try { f = fs.readdirSync(dir).find((x) => x.startsWith(`OLY_E_${model.slice(1)}_`) && x.endsWith('.OE.0100.bin')); } catch { return null; }
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
}
export async function heatFacts() {
  const t = tester(), { ok } = t, skipped = [];
  const { heatModule, thermistorPairs } = await import('../src/fw/facts-power.mjs');
  for (const m of MODULES) {
    const img = mainBlock(m);
    if (!img) { skipped.push(`${m}: no main block`); continue; }
    const f = heatModule(img), hex = (x) => `0x${(x >>> 0).toString(16)}`;
    ok(Object.keys(f.handlers).join() === (m === 'E147' ? '51,56' : '51'), `${m}: the BC commands ${Object.keys(f.handlers)}`);
    if (m === 'E143') ok([f.task, f.request, f.handlers[51], f.on, f.state].map(hex).join() === '0x5004f2bb,0x5004f303,0x5013fe4d,0xa32bff8c,0xa32bff8e', `E143: ${[f.task, f.request, f.handlers[51], f.on, f.state].map(hex)}`);
    if (['E143', 'E146', 'E147'].includes(m)) {
      const p = thermistorPairs(img), at25 = p.find(([c]) => c === 25)?.[1];
      ok(at25 === 2048, `${m}: 25 C reads ${at25}`);
    }
    if (m === 'E143') {
      const two = Uint8Array.from(img), at = f.task - 0x50000000;
      two[at] ^= 0xFF;
      ok(/tasks of PER_CCD_TEMP/.test(thrown(() => heatModule(two)) ?? ''), `${m}, control: a task of another form is refused: ${thrown(() => heatModule(two))}`);
    }
  }
  return { checks: t.checks, bad: t.bad, skipped };
}

async function open(opts) {
  const { openSession } = await import('../host/session.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const s = await openSession({ model: MODEL, nvram: 'off', out: null, battery: '60', ...opts, say: () => {} });
  let last = null;
  const env = s.player.env, prev = env.onFrame;
  env.onFrame = (w, h, raw, meta) => { last = { w, h, raw: raw.slice() }; prev?.(w, h, raw, meta); };
  const step = (tok) => { const r = s.step(tok); if (!r.ok) throw new Error(`${tok}: ${r.error}`); return r; };
  // the orange pixels of a box of the last published frame
  const orange = (x0, y0, w, h) => {
    if (!last) s.player.publish_frame();              // (the start's frame came before the hook, and none since)
    if (!last) throw new Error(`no frame: ${s.player.frame_error}`);
    const n = last.raw.byteLength / last.h / last.w;
    let k = 0;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const at = (y * last.w + x) * n; if (last.raw[at] > 80 && last.raw[at + 1] < 90 && last.raw[at + 2] > 170) k++; }
    return k;
  };
  return { s, step, orange, heat: () => s.player.session?.heat ?? null, events: () => s.player.session.heat.events.map((e) => e.state).join() };
}
// the mark beside the touch sign, "Heat", and the message's middle; two measurements, 2 s apart, and the slack
const MARK = [76, 448, 90, 40], MESSAGE = [200, 100, 500, 430], TWO = 'wait:4600';
const NORMAL = 2048, ATTENTION = 694, WARN = 693, LOCK = 685, COOL = 842, OPEN = 3935, PACK_WARN = 1219;

export async function levelSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const x = await open({ heat: '25' }), at = (value, n = TWO) => { x.step(value); return x.step(n).frame; };
  const first = at(`heat:raw=${NORMAL}`, 'wait:9000'), h = x.heat(), asked = h.asked[51];
  ok(h.state() === 0 && h.on() === 1 && x.events() === '' && asked >= 5 && x.orange(...MARK) === 0, `${MODEL}: at 2048 state ${h.state()}, ${asked} measurements, events ${x.events()}, ${x.orange(...MARK)} orange pixels`);
  at(`heat:raw=${ATTENTION}`);
  ok(h.state() === 1 && x.events() === '', `${MODEL}: 694: state ${h.state()}, events ${x.events()}`);
  // one sample of 693, then two
  const n = h.asked[51];
  x.step(`heat:raw=${WARN}`);
  while (h.asked[51] === n) x.step('wait:100');
  x.step('wait:200');
  const one = [h.state(), x.events()];
  const hot = x.step('wait:2300').frame, mark = x.orange(...MARK);
  ok(J(one) === '[1,""]' && h.state() === 3 && x.events() === '3', `${MODEL}: 693: after one sample ${J(one)}, after two state ${h.state()}, events ${x.events()}`);
  ok(mark > 300 && hot !== first, `${MODEL}: the mark is on the screen: ${mark} orange pixels`);
  at('heat:raw=800');
  ok(h.state() === 2 && x.events() === '3' && x.orange(...MARK) > 300, `${MODEL}: 800: state ${h.state()}, events ${x.events()}, the mark stays (${x.orange(...MARK)})`);
  const cool = at(`heat:raw=${COOL}`);
  ok(h.state() === 0 && x.events() === '3,0' && cool === first, `${MODEL}: 842: state ${h.state()}, events ${x.events()}, the first picture again: ${cool}, ${first}`);
  at(`pack-temp:raw=${PACK_WARN}`);
  ok(h.state() === 3 && x.events() === '3,0,3', `${MODEL}: the pack at 1219: state ${h.state()}, events ${x.events()}`);
  at(`heat:raw=${OPEN}`);
  ok(h.state() === 3 && h.on() === 1, `${MODEL}: a sensor that reads open: state ${h.state()}, on ${h.on()}`);
  at('pack-temp:25'); at('heat:25');
  ok(h.state() === 0 && x.events() === '3,0,3,0', `${MODEL}: both at 25 C: ${x.events()}`);
  at('heat:raw=0');
  const off = h.asked[51];
  at(`heat:raw=${LOCK}`, 'wait:12000');
  ok(h.on() === 0 && h.asked[51] === off && h.state() === 0 && x.s.player.phase === 'running', `${MODEL}: a sensor without a reading stops the module: on ${h.on()}, ${h.asked[51] - off} measurements after it, state ${h.state()}`);
  const used = x.s.player.stand_ins_in_use();
  ok(['H-CCDTEMP', 'S-CAMTEMP', 'A-CAMTEMP-1', 'S-PACKTEMP', 'A-PACKTEMP-1'].every((k) => used.includes(k)), `${MODEL}: the stand-ins ${used.filter((k) => /TEMP/.test(k))}`);
  x.s.close();
  if (MODEL === 'E147') {
    for (const [v, want] of [[744, 1], [625, 3], [615, 4]]) {
      const y = await open({ heat: '25' });
      y.heat().reading = (command) => (command === 56 ? v : NORMAL);
      y.step('wait:7000');
      ok(y.heat().state() === want, `E147: its second sensor alone at ${v}: state ${y.heat().state()}, want ${want}`);
      y.s.close();
    }
  }
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

export async function lockSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-heat-')), nvram = path.join(dir, 'settings');
  try {
    let x = await open({ heat: '25', nvram });
    const S = x.s.player.session, dial = (S.status().mode_dial_positions ?? []).findIndex((p) => p.name === 'MOVIE');
    x.step(MODEL === 'E147' ? 'switch:still_movie=1' : `switch:mode_dial=${dial}`);
    x.step('wait:1000'); x.step('rec'); x.step('wait:2000');
    const ca = S.camapp;
    ok(ca.filming(), `${MODEL}: REC records`);
    x.step(`heat:raw=${WARN}`);
    const r = x.step('wait:12000');
    ok(x.events() === '3' && ca.filming() && r.phase === 'running' && r.gui.endsWith('ID_ST_CA_REQ_DISP'), `${MODEL}: 10 s in the warning the movie goes on: events ${x.events()}, recording ${ca.filming()}, ${r.gui}, ${r.phase}`);
    x.step(`heat:raw=${LOCK}`);
    const w = x.step(TWO), files = () => x.step('card-ls').card.filter((f) => !f.dir).map((f) => f.path.split('/').at(-1)).join();
    ok(x.events() === '3,4' && !ca.filming() && w.gui.endsWith('ID_ST_WARNING') && /^\w+\.MOV$/.test(files()), `${MODEL}: locked, the movie has ended and is on the card: ${x.events()}, ${ca.filming()}, ${w.gui}, ${files()}`);
    ok(x.orange(...MESSAGE) > 5000, `${MODEL}: the message is on the screen: ${x.orange(...MESSAGE)} orange pixels`);
    const locked = x.heat().locks.at(-1);
    let rec = null;
    for (let k = 0; k < 12 && x.s.player.phase !== 'off'; k++) rec = x.step('wait:1000');
    const own = rec?.own_off, after = own ? (own.lab_ns - locked) / 1e9 : null;
    ok(x.s.player.phase === 'off' && own?.reason === 'FORCE' && after > 7.9 && after < 10 && /too hot/.test(x.s.player.own_off.text) && !x.s.player.slept, `${MODEL}: off by itself ${after} s after the lock: ${J(x.s.player.own_off)}`);
    x.s.close();
    // the next starts from the kept settings
    x = await open({ heat: `raw=${LOCK}`, nvram });
    const g = x.step('wait:1000');
    ok(g.gui.endsWith('ID_ST_WARNING') && x.heat().state() === 4 && x.orange(...MESSAGE) > 5000, `${MODEL}: started too hot: ${g.gui}, state ${x.heat().state()}, the message: ${x.orange(...MESSAGE)} orange pixels`);
    for (let k = 0; k < 12 && x.s.player.phase !== 'off'; k++) x.step('wait:1000');
    ok(x.s.player.phase === 'off' && /too hot/.test(x.s.player.own_off?.text ?? ''), `${MODEL}: ... and off again: ${x.s.player.phase}, ${J(x.s.player.own_off)}`);
    x.s.close();
    x = await open({ heat: 'raw=800', nvram });
    const s = x.step('wait:1000');
    ok(s.gui.endsWith('ID_ST_CA_REQ_DISP') && x.heat().state() === 2 && x.orange(...MARK) > 300, `${MODEL}: cooler, at 800, it starts: ${s.gui}, state ${x.heat().state()}, the mark: ${x.orange(...MARK)} orange pixels`);
    x.step('power:off');
    x.s.close();
    x = await open({ heat: `raw=${COOL}`, nvram });
    x.step('wait:1000');
    ok(x.heat().state() === 0 && x.orange(...MARK) === 0 && x.orange(...MESSAGE) < 500, `${MODEL}: at 842 with no mark and no message: state ${x.heat().state()}, ${x.orange(...MARK)} and ${x.orange(...MESSAGE)} orange pixels`);
    x.s.close();
    // cooled between the lock and the power-off, which comes all the same; then a restart, at the option's 25 C
    x = await open({ heat: '25' });
    const h = x.heat();
    x.step(`heat:raw=${LOCK}`); x.step(TWO);
    const at = h.locks.at(-1);
    x.step('heat:25');
    let end = null;
    for (let k = 0; k < 12 && x.s.player.phase !== 'off'; k++) end = x.step('wait:1000');
    const late = (end?.own_off?.lab_ns - at) / 1e9, said = x.s.player.own_off?.text ?? '', states = h.events.map((e) => e.state).join();
    ok(x.s.player.phase === 'off' && states === '4,0' && late > 7.9 && late < 10 && /too hot/.test(said), `${MODEL}: cooled after the lock, off ${late} s after it by the heat: ${x.s.player.phase}, events ${states}, ${said}`);
    x.step('restart');
    const again = x.step('wait:10000');
    ok(again.phase === 'running' && again.gui.endsWith('ID_ST_CA_REQ_DISP') && x.heat().state() === 0 && /a restart, starts it again at the temperature the session was started with/.test(said), `${MODEL}: a restart runs at the option's temperature, as the text says: ${again.phase}, ${again.gui}, state ${x.heat().state()}, ${said}`);
    x.s.close();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

const SLEEP_AFTER = 32;                                  // MODE_SLEEP, seconds
export async function sleepSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const x = await open({ heat: '25', sleep: 'on' }), h = x.heat();
  x.step(`SET:${SLEEP_AFTER}=60`); x.step('info'); x.step('wait:58000');
  const before = h.asked[51];
  x.step('wait:6000');
  const asleep = h.asked[51];
  x.step('wait:6000');
  const still = h.asked[51];
  x.step('info'); x.step('wait:5000');
  ok(before >= 25 && still === asleep && h.asked[51] >= still + 2 && h.state() === 0 && x.s.player.phase === 'running', `${MODEL}: ${before} measurements awake, ${asleep}, ${still} asleep, ${h.asked[51]} awake again`);
  x.s.close();
  // on an empty pack the sleep's timer powers the camera off, for the same reason as the heat does
  const y = await open({ heat: '25', sleep: 'on', battery: 'empty' });
  y.step(`SET:${SLEEP_AFTER}=60`); y.step('info');
  let rec = null;
  for (let k = 0; k < 15 && y.s.player.phase !== 'off'; k++) rec = y.step('wait:5000');
  ok(y.s.player.phase === 'off' && rec?.sleep?.how === 'power off' && !rec.own_off, `${MODEL}, control: the sleep's power-off is the sleep's: ${y.s.player.phase}, ${J(rec?.sleep)}, ${J(rec?.own_off)}`);
  y.s.close();
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

export async function compSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { MODULE_EVENT_PUBLISH } = await import('../src/lab/camapp.mjs');
  for (const [to, over] of [['45', 1], ['35', 0]]) {
    const x = await open({ heat: '25' }), S = x.s.player.session;
    let n = 0;
    S.lab.observe_too(MODULE_EVENT_PUBLISH, (l, r) => { if (r.d0 >>> 0 === 0x041D0001) n += 1; }, 'obs-test-window');
    const b = S.status().mode_dial_positions.findIndex((p) => p.name === 'B');
    for (const tok of ['scene:on', `switch:mode_dial=${b}`, 'wait:1000', 'main_dial:-1', 'wait:1000', 'main_dial:-1', 'wait:1000', 's2', 'wait:2000', `heat:${to}`, 'wait:5000']) x.step(tok);
    const first = S.storage.next_file;
    for (const tok of ['s2', 'wait:4000', 's2', 'wait:4000']) x.step(tok);
    ok(n === over && S.storage.next_file - first === (over ? 0 : 1) && x.events() === '', `${MODEL}, prepared at 25 C, ${to} C at the start: ${n} events, ${S.storage.next_file - first} pictures (want ${over}, ${over ? 0 : 1})`);
    x.s.close();
  }
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

export async function replaySession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const player = () => new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, debug_api: true, heat: '25' }, { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, battery: '60' });
  const seen = (pl) => ({ phase: pl.phase, text: pl.own_off?.text ?? null, ns: pl.log.at(-1)?.lab_ns, events: seen.heat.events.map((e) => [e.state, e.lab_ns]), frame: pl.frame?.[3] ?? null });
  const run = (entries) => {
    const pl = player();
    pl.open_session();
    seen.heat = pl.session.heat;
    try {
      if (entries) { pl.replaying = true; pl.run_replay(entries); return { ...seen(pl), error: pl.error?.message ?? null }; }
      const give = (input) => { const n = pl.submit(input); pl.tick(); return pl.pop_result(n); };
      const wait = (ms) => { for (let k = 0; k < ms / 500 && pl.session; k++) give({ type: 'token', token: 'WAIT:500' }); };
      wait(1000);
      for (const [what, value, ms] of [['camera', `raw=${WARN}`, 5000], ['pack', '10', 1000], ['camera', `raw=${LOCK}`, 14000]]) { give({ type: 'heat', what, value }); wait(ms); }
      return { ...seen(pl), error: pl.error?.message ?? null, log: pl.log.map((e) => JSON.parse(J(e))) };
    } finally { pl.close_session(); }
  };
  const { log, ...a } = run(null), b = run(log), cool = run(log.filter((e) => e.input?.value !== `raw=${LOCK}`));
  ok(a.phase === 'off' && /too hot/.test(a.text ?? '') && a.events.map(([s]) => s).join() === '3,4', `${MODEL}: the session: ${J(a)}`);
  ok(J({ ...a, phase: null }) === J({ ...b, phase: null }) && b.phase === 'replaying', `${MODEL}: its replay: ${J(b)}, the session ${J(a)}`);
  ok(cool.events.map(([s]) => s).join() === '3' && cool.text === null, `${MODEL}, control: without the hottest input: ${J(cool)}`);
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

const REFUSED = { E143: 0x5013FE4D };                     // BC's command 51 with the driver not started: 0x8206
export async function askSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { Heat } = await import('../src/lab/heat.mjs');
  const was = process.env.OM_IS_MCU;
  process.env.OM_IS_MCU = 'native';
  try {
    const x = await open({ heat: '25' }), states = [];
    for (const v of [NORMAL, ATTENTION, WARN, COOL]) { x.step(`heat:raw=${v}`); x.step(TWO); states.push(x.heat().state()); }
    const log = x.s.player.session.is_mcu.mcu.log.filter((e) => e.command.startsWith('0a')).at(-1)?.reply;
    ok(J(states) === '[0,1,3,0]' && x.events() === '3,0' && x.heat().asked[51] === 0, `${MODEL}, OM_IS_MCU=native: states ${J(states)}, events ${x.events()}, ${x.heat().asked[51]} answers of S-CAMTEMP's own`);
    ok(log === `00${'4a03'.repeat(MODEL === 'E147' ? 4 : 1)}`, `${MODEL}: the controller's reply to 0a: ${log}`);
    x.s.close();
  } finally { if (was === undefined) delete process.env.OM_IS_MCU; else process.env.OM_IS_MCU = was; }
  const up = Heat.prototype.bring_up;
  let asks = 0;
  Heat.prototype.bring_up = function (publish) {
    if (REFUSED[MODEL]) this.lab.observe_too(REFUSED[MODEL], () => { asks += 1; }, 'obs-ask');
    this.s.opts.mutant = 'no-camtemp';
    try { return up.call(this, publish); } finally { delete this.s.opts.mutant; }
  };
  try {
    const x = await open({ heat: `raw=${LOCK}` });
    x.step('wait:1000');
    const from = asks;
    x.step('wait:5000');
    ok(x.heat().state() === 0 && x.events() === '' && x.heat().asked[51] === 0 && (!REFUSED[MODEL] || (asks - from >= 45 && asks - from <= 51)), `${MODEL}, control (no-camtemp): state ${x.heat().state()}, events ${x.events()}, ${asks - from} requests in 5 s`);
    x.s.close();
  } finally { Heat.prototype.bring_up = up; }
  const taken = [];
  for (const o of [{}, { heat: '25' }, { heat: '40' }]) {
    const x = await open(o), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'om-heat-')), to = path.join(dir, 'a.jpg');
    try {
      x.step('scene:on'); x.step('wait:1000'); x.step('s2'); x.step('wait:3000');
      const file = x.step('card-ls').card.find((f) => /\.JPG$/.test(f.path));
      x.step(`card-get:${file.path}=${to}`);
      // (without the moment it was taken, the computer's clock)
      taken.push(Buffer.from(fs.readFileSync(to).toString('latin1').replace(/\d{4}:\d\d:\d\d \d\d:\d\d:\d\d/g, ''), 'latin1'));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    x.s.close();
  }
  const [none, ...warm] = taken, differs = warm.map((b) => [...b.keys()].filter((k) => b[k] !== none[k]));
  ok(none.length > 10000 && warm.every((b) => b.length === none.length) && differs[0].length === 2 && J(differs[0]) === J(differs[1])
    && J(warm.map((b, i) => differs[i].map((k) => b[k]))) === '[[25,25],[40,40]]' && differs[0].every((k) => none[k] === 0),
    `${MODEL}: pictures without the module, at 25 C and at 40 C differ in the degrees alone: ${J(differs)}, ${J(warm.map((b, i) => differs[i].map((k) => b[k])))}`);
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

export async function refusals() {
  const t = tester(), { ok } = t;
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const opened = async (o) => { try { (await openSession({ model: MODEL, nvram: 'off', out: null, ...o, say: () => {} })).close(); return 'OPENED'; } catch (e) { return e.message; } };
  const made = (args, env = {}) => { try { new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', out: '<out>', no_wait_on_error: true, ...args }, { rom: loadImage(), ...env }).new_session(); return null; } catch (e) { return e.message; } };
  const runs = !!MODEL_INFO.power_native, first = runs ? /needs control camapp 3/ : /do not run in the lab/, o = runs ? { camapp: '2' } : {};
  for (const [opt, key, arg] of [['--heat', 'heat', 'heat'], ['--pack-temp', 'packTemp', 'pack_temp']]) {
    const a = await opened({ [key]: '25', ...o }), b = made({ [arg]: '25', ...o });
    ok([a, b].every((x) => x?.startsWith(`${opt} 25: `) && first.test(x)), `${MODEL}: ${opt} is refused: ${a} / ${b}`);
    if (!runs) continue;
    ok(/OM_POWER_LATER=off/.test(made({ [arg]: '25' }, { power_later: 'off' }) ?? ''), `${MODEL}: ${opt} with OM_POWER_LATER=off: ${made({ [arg]: '25' }, { power_later: 'off' })}`);
    ok(/degrees Celsius/.test(await opened({ [key]: 'hot' })) && /degrees Celsius/.test(made({ [arg]: 'hot' }) ?? ''), `${MODEL}: ${opt} hot is refused with its forms`);
    const taken = made({ [arg]: '25' }, { battery: '60' });
    ok(taken === null, `${MODEL}, control: ${opt} 25 is taken: ${taken}`);
  }
  if (runs) {
    const x = await open({});
    const e = x.s.step('heat:60');
    ok(!e.ok && /start it with --heat/.test(e.error), `${MODEL}: heat: in a session without --heat: ${e.error}`);
    x.s.close();
    // the pack's temperature where nothing measures it (H-PWRCHECK and the heat module alone do)
    const NOTHING = /(--pack-temp raw=3100|pack-temp): nothing measures the pack in this session; start it with --battery/;
    const a = await opened({ packTemp: 'raw=3100' }), b = made({ pack_temp: 'raw=3100' });
    ok(NOTHING.test(a) && NOTHING.test(b ?? ''), `${MODEL}: --pack-temp alone is refused: ${a} / ${b}`);
    const y = await open({ battery: undefined }), f = y.s.step('pack-temp:raw=3100');
    ok(!f.ok && NOTHING.test(f.error), `${MODEL}: pack-temp: in a session that does not measure it: ${f.error}`);
    y.s.close();
    for (const o of [{ battery: '60' }, { usb: 'charger' }, { heat: '25' }]) {
      const z = await open({ battery: undefined, packTemp: '20', ...o }), g = z.s.step('pack-temp:raw=3100');
      ok(g.ok && z.s.player.session.pack_temp.raw === 3100, `${MODEL}, control: with ${J(o)} both are taken: ${g.error}`);
      z.s.close();
    }
  } else {
    for (const tok of ['heat:60', 'pack-temp:60']) {
      const x = await open({ battery: undefined }), e = x.s.step(tok);
      ok(!e.ok && e.error.includes(`${tok.split(':')[0]}: `) && first.test(e.error), `${MODEL}: ${tok} is refused for the body: ${e.error}`);
      x.s.close();
    }
  }
  return { checks: t.checks, bad: t.bad, skipped: [] };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const parts = [['units', heatUnits], ['facts', heatFacts], ['levels', levelSession], ['lock', lockSession], ['sleep', sleepSession], ['comp', compSession], ['replay', replaySession], ['ask', askSession], ['refusals', refusals]];
  const all = process.env.OM_EMU_MODEL === 'E144' ? ['refusals'] : parts.map(([n]) => n), asked = process.argv[2]?.split(',') ?? all;
  if (asked.some((n) => !parts.some(([p]) => p === n))) { console.log(`parts: ${parts.map(([n]) => n)}`); process.exit(2); }
  let bad = 0;
  for (const [name, fn] of parts) {
    if (!asked.includes(name)) continue;
    const r = await fn();
    console.log(`the camera's temperatures, ${name}: ${r.checks - r.bad.length}/${r.checks}${r.skipped.length ? `, ${r.skipped.length} SKIPPED` : ''}`);
    [...r.bad, ...r.skipped.map((l) => `SKIPPED ${l}`)].forEach((l) => console.log('  ', l));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
