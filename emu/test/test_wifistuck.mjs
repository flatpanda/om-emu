// The wireless rows of the menu without a radio (S-WIFIMNGR, src/lab/camapp.mjs; docs/hle-gaps/4.10.md 4.10.7, 4.10.12):
// Wireless Shutter Setting > Start Pairing and Device Connection's setup ask the wireless manager for Bluetooth, whose
// task no session runs. Sessions with no kept state (--nvram off) on the process's model (bin/test.mjs: E143 here,
// the others in children):
//   wifiUnits    (firmware-free) what the stand-in answers to the manager's commands: a Bluetooth start -102 after 5 s,
//                the setup's (mode 0x10 or 0x100) on at once, a stop 0 at once or after the start's 5 s; Wi-Fi's start
//                the failure's two callbacks from its parameter block, its stop the second; a start without its block,
//                another command and a message of another length have no answer and stop the session by name. Under
//                S-TRAACK, what follows connectBle and disconnectBle: the pairing's end after 5 s, the stop's after it,
//                and by name a start of another kind, a start that waits and a waiting stop in a start
// E143, E146 and E147 (control camapp 3):
//   pairSession  Start Pairing shows its page; the start's failure ends it and the shooting screen comes back; a second
//                pairing does the same; MENU opens the menu
//   setupSession the setup's last OK shows its page; the Bluetooth comes on, Wi-Fi's start fails, and the application
//                stops both and shows the shooting screen; with the failure's second callback (kind 3, event 0x41c0004)
//                left out the page stays and MENU does nothing (4.10.15's table)
//   offSession   the power lever's off while the page is up: the application's shutDown comes after the failed start's
//                answer, 5 s on, and the power-off runs to its end
//   control      with the mutant no-wifimngr (the ready byte left alone) the GUI stays in ID_ST_BLACK_SCREEN after both
//                rows' last OK, and MENU does nothing
// E137 to E142, E144, E145 and E148 (control camapp 1, where S-TRAACK answers the transactions):
//   ackSession   Start Pairing on E144, E145 and E148 (the others have no such row): its page; MENU opens nothing in the
//                5 s; the start's end and the stop's come from the stand-in, the application's Bluetooth state (BLE_STATE)
//                is 1 until then and 0 after; MENU opens the menu; a second start ends the same way. The control: with the
//                mutant no-wifimngr the state stays 1 and MENU does nothing
//   ackSetup     Device Connection's setup on all of them but E144 and E145: its start is of another kind, whose end is
//                not the pairing's, and stops the session by name
//   ackOff       on E148 and E144, whose power-off the lab follows to the supply's cut (SupplyCut): the lever's off while
//                the page is up. The application's save, and the cut, come after the start's end; with the mutant neither
//                comes
//   eyeSession   E143, E146, E147, E144 and E148: the eye sensor while the pairing's page is up is not taken, by name, and
//                the session goes on; after the start's end it is. The control, the mutant pairing-unchecked, stops there
//   node emu/test/test_wifistuck.mjs   (OM_EMU_MODEL=E146 and so on for the others; exit 1 on a failure)
import path from 'node:path';

const J = path.resolve(new URL('..', import.meta.url).pathname);
export const WIFI_BODIES = ['E146', 'E147', 'E148', 'E144', 'E145', 'E142', 'E140', 'E139', 'E137'];
const PAIR = ['menu', 'right', 'right', 'right', 'down', 'down', 'ok', 'ok'];
const SETUP = ['menu', 'right', 'right', 'right', 'down', 'down', 'down', 'ok', 'ok', 'ok', 'ok'];
const MENU = 'SS_MENU/ID_ST_MENU', STUCK = 'SS_COMMON/ID_ST_BLACK_SCREEN';
const down = (n) => Array(n).fill('down');
// control camapp 1: the way to Start Pairing from the shooting screen, and from the menu MENU opens afterwards (again)
const PAIRING = /^Pairing in progress/;
const ACK_PAIR = {
  E148: { to: PAIR, again: ['ok', 'ok'] },
  E144: { to: ['menu', ...down(5), 'ok', ...down(5), 'ok', 'down', 'right', 'ok'], again: ['ok', 'down', 'right', 'ok'] },
  E145: { to: ['menu', 'menu', ...down(5), 'right', ...down(4), 'ok', 'down', 'right', 'ok'], again: ['ok', 'down', 'right', 'ok'] },
};
// and to the last OK of Device Connection's setup
const DEVICE = ['menu', ...down(3), 'right', 'down', 'ok', 'ok', 'ok'];
const ACK_SETUP = { E148: SETUP, E142: DEVICE, E140: DEVICE, E137: DEVICE, E139: ['menu', ...down(3), 'right', 'up', 'ok', 'ok', 'ok', 'ok'] };
const ACK_OFF = ['E148', 'E144'];
// the application's word of its Bluetooth state (D: the one its updateBleState writes, E148 0x50cf03a7 `mov
// d2,(0x61e49268)`; E145 the one its readers test, 0x50c0a244): 0 off, 1 starting
const BLE_STATE = { E144: 0x61E488A0, E145: 0x61A3D0F8, E148: 0x61E49268 };

const tester = async () => {
  const { MODEL } = await import('../src/fw/model.mjs'), bad = [], r = { checks: 0, bad };
  return { MODEL, r, ok: (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); } };
};
const short = (rec) => `${rec?.token}: ${String(rec?.error ?? 'ok').slice(0, 300)}, ${rec?.gui}`;

export async function wifiUnits() {
  const { ok, r } = await tester();
  const { wifi_rule, ble_rule, CamApp } = await import('../src/lab/camapp.mjs');
  const BLE_FAIL = [['ble_off', -102, 5e9]], is = (words, mode, want) => { const a = wifi_rule(words, mode); return JSON.stringify(a && [a.command, a.param, a.answers]) === JSON.stringify(want); };
  ok(is([0, 0, 2, 0x1000], 0x40, [2, 0x1000, BLE_FAIL]) && is([0, 0, 0x01000002, 0x1000], 0x80, [2, 0x1000, BLE_FAIL]), `a Bluetooth start: ${JSON.stringify(wifi_rule([0, 0, 2, 0x1000], 0x40))}`);
  ok([0x10, 0x100].every((mode) => is([0, 0, 2, 0x1000], mode, [2, 0x1000, [['ble_on', 0, 0]]])), `the setup's Bluetooth start is on at once: ${JSON.stringify(wifi_rule([0, 0, 2, 0x1000], 0x10))}`);
  ok(is([0, 0, 0xFF000003, 0], 0, [3, 0, [['ble_off', 0, 0]]]), `a Bluetooth stop: ${JSON.stringify(wifi_rule([0, 0, 0xFF000003, 0]))}`);
  ok(is([0, 0, 0, 0x1000], 0x10, [0, 0x1000, [[6, 0, 0], [3, 0, 0]]]) && is([0, 0, 0xFF000001, 0], 0, [1, 0, [[3, 0, 0]]]), `Wi-Fi's start fails, its stop is answered: ${JSON.stringify([wifi_rule([0, 0, 0, 0x1000], 0x10), wifi_rule([0, 0, 0xFF000001, 0])])}`);
  ok([[0, 0, 0, 0], [0, 0, 0x02000000, 0x1000], [0, 0, 4, 0], [0, 0, 2, 0], [5, 0, 3, 0], null].every((w) => wifi_rule(w) === null), 'a start without its block, Wi-Fi\'s start in the manager\'s third state, another command, a message with a reply queue and none have no answer');
  // posts as the queue's hook hands them over: another command stops by name, a start's block gives the callbacks
  const at = { 0x100: 0, 0x104: 0, 0x108: 6, 0x10C: 0x1000, 0x1098: 0xAA0010, 0x10B8: 0x33, 0x10C4: 0x66 }, bytes = Uint8Array.of(0, 1, 0, 0, 16, 0, 0, 0);
  const app = { s: { lab: { sim: { read: () => bytes, u32: (a) => at[a] }, lab_time: () => 7 } }, wifi_due: [], wifi_radio: 0, wifi_callbacks: null, wifi_requests: 0, log: [] };
  const post = (command) => { at[0x108] = command; try { CamApp.prototype.wifi_post.call(app, { a0: 0, mdr: 0x60000000 }); return 'taken'; } catch (e) { return e.message; } };
  const said = post(6);
  ok(/^S-WIFIMNGR: the wireless manager was sent command 6 .*no wireless module/.test(said) && app.wifi_due.length === 0, `another command stops by name: ${said}`);
  const due = () => JSON.stringify(app.wifi_due.splice(0).map((x) => [x.command, x.param, x.to, x.result, x.due]));
  const got = [post(2), due(), post(0), due(), JSON.stringify(app.wifi_callbacks)];
  at[0x10C] = 0;
  got.push(post(0xFF000003), due());
  ok(JSON.stringify(got) === JSON.stringify(['taken', '[[2,4096,"ble_on",0,7]]', 'taken', '[[0,4096,6,0,7],[0,0,3,0,7]]', '[[6,102],[3,51]]', 'taken', `[[3,0,"ble_off",0,${5e9 + 7}]]`]) && app.wifi_requests === 3,
    `the setup's start, Wi-Fi's start, and a stop that waits for the module's answer: ${JSON.stringify(got)}`);
  // under S-TRAACK: connectBle (kind, wait) and disconnectBle (wait) at the exec, the request's arguments from +32
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const rules = [[true, 0, true], [false, 0], [false, 1], [true, 1, true], [true, 0, false]].map((x) => ble_rule(...x));
  ok(same(rules, [{ event: true, after: 5e9 }, { event: true, after: 0 }, { event: false, after: 0 }, null, null]), `ble_rule: ${JSON.stringify(rules)}`);
  const asks = (mutant, ...list) => {
    const args = {}, a2 = { s: { lab: { mutant, sim: { u32: (a) => args[a] }, lab_time: () => 7 } }, ble: { start: 10, stop: 11, pairing: 5, event: 292 }, wifi_due: [], wifi_requests: 0, log: [] };
    let said = null;
    for (const [id, ...v] of list) {
      v.forEach((x, k) => { args[0x120 + k * 4] = x; });
      try { CamApp.prototype.wifi_ask.call(a2, id, 0x100, 0x60000000); } catch (e) { said = e.message; }
    }
    return { due: a2.wifi_due.map((x) => [x.event, x.due]), n: a2.wifi_requests, said };
  };
  const both = asks(null, [10, 5, 0], [11, 0], [12, 0]), idle = asks(null, [11, 1], [11, 0]), waits = asks(null, [10, 1, 1]), setup = asks(null, [10, 0, 0]), during = asks(null, [10, 5, 0], [11, 1]), off = asks('no-wifimngr', [10, 5, 0]);
  ok(same(both, { due: [[true, 5e9 + 7], [true, 5e9 + 7]], n: 2, said: null }), `a start and a stop in it end in turn, another transaction is left alone: ${JSON.stringify(both)}`);
  ok(same(idle, { due: [[false, 7], [true, 7]], n: 2, said: null }), `a stop that waits has no event, another has: ${JSON.stringify(idle)}`);
  ok(waits.n === 0 && /^S-WIFIMNGR: connectBle \(TRA 10, kind 1, wait 1\) .*waits for the Bluetooth to start/.test(waits.said), `a start that waits stops by name: ${waits.said}`);
  ok(setup.n === 0 && setup.due.length === 0 && /^S-WIFIMNGR: connectBle \(TRA 10, kind 0, wait 0\) .*is not the pairing's start/.test(setup.said), `a start of another kind stops by name: ${setup.said}`);
  ok(during.n === 1 && /^S-WIFIMNGR: disconnectBle \(TRA 11, wait 1\) .*while a Bluetooth start has not ended/.test(during.said), `a stop that waits in a start stops by name: ${during.said}`);
  ok(off.n === 0 && off.due.length === 0 && off.said === null, `the mutant takes none: ${JSON.stringify(off)}`);
  return r;
}

async function open(name, mutant = null, goOn = false) {
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ settle: 450, goOn, nvram: 'off', out: path.join(J, 'out/test-wifistuck', `${name}-${process.pid}`), say: () => {} });
  if (s.failed) throw new Error(`${name}: the session's start: ${s.failed.message}`);
  const play = s.player.session, steps = play.steps;
  if (mutant) play.lab.mutant = mutant;
  // the tokens in order, up to one that fails: the last record, the texts drawn and the stand-in's log in them
  const run = (...tokens) => {
    const n = steps.length;
    let rec = null;
    for (const t of tokens) { rec = s.step(t); if (!rec.ok) break; }
    const seen = steps.slice(n);
    return { rec, texts: seen.flatMap((x) => x.texts ?? []), wifi: seen.flatMap((x) => x.camapp ?? []).filter(([k]) => k === 'wifi').map(([, d]) => d) };
  };
  return { s, run, steps, lab: play.lab, app: play.camapp };
}
// the log of one failed start: the start, its answer after 5 s, the application's stop and its answer
const FAILED = [/^WIFI_MNGR command 2 \(Bluetooth start\): result -102 in 5000 ms$/, /^Bluetooth off, result -102 \(command 2\)/, /^WIFI_MNGR command 3 \(Bluetooth stop\): result 0 in 0 ms$/, /^Bluetooth off, result 0 \(command 3\)/];
const failed = (log) => log.length === FAILED.length && FAILED.every((re, k) => re.test(log[k]));

async function rowSession(name, tokens, page) {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-${name}`);
  try {
    const x = S.run(...tokens);
    ok(x.rec.ok && x.rec.gui !== STUCK && page.every((t) => x.texts.some((y) => y?.startsWith(t))), `${name}: the last OK shows its page (${short(x.rec)}; ${JSON.stringify([...new Set(x.texts)].slice(-6))})`);
    // MENU while the module starts, then the failure: the page is gone, and MENU opens the menu
    const early = S.run('wait:1000', 'menu', 'wait:300'), end = S.run('wait:5000'), log = [...x.wifi, ...early.wifi, ...end.wifi];
    ok(early.rec.ok && early.wifi.length === 0 && early.rec.gui !== MENU, `${name}: MENU opens nothing while the module starts (${short(early.rec)}; ${JSON.stringify(early.wifi)})`);
    ok(end.rec.ok && end.rec.frame !== x.rec.frame && /ready byte set/.test(log[0]) && failed(log.slice(1)), `${name}: the failed start ends it (${short(end.rec)}, frames ${x.rec.frame} ${end.rec.frame}; ${JSON.stringify(log)})`);
    const menu = S.run('menu', 'wait:500');
    ok(menu.rec.ok && menu.rec.gui === MENU, `${name}: MENU opens the menu (${short(menu.rec)})`);
    // the menu opens on the row it was left on
    const y = S.run('ok', 'ok'), e2 = S.run('wait:6000'), m2 = S.run('menu', 'wait:500');
    ok(y.rec.ok && page.every((t) => y.texts.some((z) => z?.startsWith(t))) && failed([...y.wifi, ...e2.wifi]) && m2.rec.gui === MENU,
      `${name}: a second start fails the same way (${short(y.rec)}; ${JSON.stringify([...y.wifi, ...e2.wifi])}; ${short(m2.rec)})`);
    ok(S.s.summary().stand_ins.includes('S-WIFIMNGR'), `${name}: S-WIFIMNGR is listed`);
  } finally { S.s.close(); }
  await stuckControl(name, tokens, ok, MODEL);
  return r;
}
async function stuckControl(name, tokens, ok, MODEL) {
  const C = await open(`${MODEL}-${name}-control`, 'no-wifimngr');
  try {
    const x = C.run(...tokens, 'wait:6000'), m = C.run('menu', 'wait:1000');
    ok(x.rec.ok && m.rec.ok && x.rec.gui === STUCK && m.rec.gui === STUCK && x.wifi.length === 0, `${name}, control: without the stand-in the GUI stays in ${STUCK} (${short(x.rec)}; ${short(m.rec)})`);
  } finally { C.s.close(); }
}
export const pairSession = () => rowSession('Start Pairing', PAIR, ['Pairing in progress.']);

// the setup's log: the Bluetooth on at once, Wi-Fi's start and its failure's two callbacks, then the application's own
// two stops, the Bluetooth's held until the module has answered its start
const SETUP_FAILED = [/^WIFI_MNGR command 2 \(Bluetooth start\): on, result 0 in 0 ms$/, /^Bluetooth on, result 0 \(command 2\)/,
  /^WIFI_MNGR command 0 \(Wi-Fi start\): kind 6, result 0 in 0 ms; kind 3, result 0 in 0 ms$/, /^Wi-Fi failed, result 0 \(command 0\)/, /^Wi-Fi stopped, result 0 \(command 0\)/,
  /^WIFI_MNGR command 1 \(Wi-Fi stop\): kind 3, result 0 in 0 ms$/, /^Wi-Fi stopped, result 0 \(command 1\)/, /^WIFI_MNGR command 3 \(Bluetooth stop\): result 0 in \d+(\.\d+)? ms$/, /^Bluetooth off, result 0 \(command 3\)/];
export async function setupSession() {
  const name = 'Device Connection', { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-${name}`);
  try {
    const x = S.run(...SETUP), end = S.run('wait:6000'), log = [...x.wifi, ...end.wifi];
    ok(x.rec.ok && x.rec.gui !== STUCK && x.texts.some((t) => t?.startsWith('Initiating...')), `${name}: the last OK shows its page (${short(x.rec)}; ${JSON.stringify([...new Set(x.texts)].slice(-6))})`);
    ok(end.rec.ok && end.rec.frame !== x.rec.frame && /ready byte set/.test(log[0]) && log.length === SETUP_FAILED.length + 1 && SETUP_FAILED.every((re, k) => re.test(log[k + 1])),
      `${name}: Wi-Fi's failed start ends it (${short(end.rec)}, frames ${x.rec.frame} ${end.rec.frame}; ${JSON.stringify(log)})`);
    const menu = S.run('menu', 'wait:500');
    ok(menu.rec.ok && menu.rec.gui === MENU, `${name}: MENU opens the menu (${short(menu.rec)})`);
    ok(S.s.summary().stand_ins.includes('S-WIFIMNGR'), `${name}: S-WIFIMNGR is listed`);
  } finally { S.s.close(); }
  const K = await open(`${MODEL}-${name}-kind6`);
  try {
    const app = K.s.player.session.camapp, post = app.wifi_post;
    app.wifi_post = function (q) { post.call(this, q); this.wifi_due = this.wifi_due.filter((a) => a.to !== 3); };
    const x = K.run(...SETUP, 'wait:6000'), m = K.run('menu', 'wait:1000'), log = [...x.wifi, ...m.wifi];
    ok(x.rec.ok && m.rec.ok && m.rec.gui !== MENU && /^Wi-Fi failed/.test(log.at(-1)), `${name}, control: without the failure's second callback the page stays (${short(m.rec)}; ${JSON.stringify(log)})`);
  } finally { K.s.close(); }
  await stuckControl(name, SETUP, ok, MODEL);
  return r;
}

// the log of one failed start under S-TRAACK: the transaction, its end after 5 s, the application's stop and its end
const ACK_ENDED = [/^connectBle \(TRA \d+, kind \d+, wait 0\): event \d+ in 5000 ms$/, /^Bluetooth off: .*event \d+ to the application \(connectBle /, /^disconnectBle \(TRA \d+, wait 0\): event \d+ in 0 ms$/, /^Bluetooth off: .*event \d+ to the application \(disconnectBle /];
const ackEnded = (log) => log.length === ACK_ENDED.length && ACK_ENDED.every((re, k) => re.test(log[k]));

export async function ackSession({ to, again }) {
  const name = 'Start Pairing', page = PAIRING;
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-${name}`), state = () => S.lab.sim.u32(BLE_STATE[MODEL]);
  try {
    for (const [n, tokens] of [['', to], [', a second start', again]]) {
      const x = S.run(...tokens), s1 = state();
      ok(x.rec.ok && s1 === 1 && x.texts.some((y) => page.test(y)), `${name}${n}: the last OK shows its page (${short(x.rec)}, state ${s1}; ${JSON.stringify([...new Set(x.texts)].slice(-6))})`);
      const early = S.run('wait:1000', 'menu', 'wait:300'), s2 = state(), end = S.run('wait:5000'), log = [...x.wifi, ...early.wifi, ...end.wifi];
      ok(early.rec.ok && early.wifi.length === 0 && early.rec.gui !== MENU && s2 === 1, `${name}${n}: MENU opens nothing in the start (${short(early.rec)}, state ${s2}; ${JSON.stringify(early.wifi)})`);
      ok(end.rec.ok && end.rec.frame !== x.rec.frame && state() === 0 && ackEnded(log), `${name}${n}: the start ends by itself (${short(end.rec)}, state ${state()}, frames ${x.rec.frame} ${end.rec.frame}; ${JSON.stringify(log)})`);
      const menu = S.run('menu', 'wait:500');
      ok(menu.rec.ok && menu.rec.gui === MENU, `${name}${n}: MENU opens the menu (${short(menu.rec)})`);
    }
    ok(S.s.summary().stand_ins.includes('S-WIFIMNGR'), `${name}: S-WIFIMNGR is listed`);
  } finally { S.s.close(); }
  const C = await open(`${MODEL}-${name}-control`, 'no-wifimngr');
  try {
    const x = C.run(...to), y = C.run('wait:7000', 'menu', 'wait:1000'), s = C.lab.sim.u32(BLE_STATE[MODEL]);
    ok(x.rec.ok && y.rec.ok && x.texts.some((t) => page.test(t)) && y.rec.gui === x.rec.gui && y.rec.gui !== MENU && s === 1 && y.wifi.length === 0,
      `${name}, control: without the stand-in the start does not end (${short(x.rec)}; ${short(y.rec)}, state ${s})`);
  } finally { C.s.close(); }
  return r;
}

// The eye sensor in the 5 s of Start Pairing: not taken, by name, and the session goes on; after the start's end it is.
// Control: with the mutant pairing-unchecked the switch is tried and ends the session
export async function eyeSession(to) {
  const name = 'Start Pairing, the eye', { MODEL, ok, r } = await tester(), why = /display switch refused: a Bluetooth start \(Start Pairing\) has no answer for another \d+ ms/;
  const S = await open(`${MODEL}-eye`, null, true), shown = () => S.s.player.session?.device;
  try {
    const x = S.run(...to, 'wait:1000'), eye = S.run('switch:eye=1'), alive = S.s.player.phase, d = shown(), end = S.run('wait:6000'), again = S.run('switch:eye=1', 'wait:500');
    ok(x.rec.ok && !eye.rec.ok && why.test(eye.rec.error) && alive === 'running' && d === 'tft' && end.rec.ok, `${name}: not taken (${short(eye.rec)}, ${alive}, ${d}; ${short(end.rec)})`);
    ok(again.rec.ok && S.s.player.session.status().asked === 'evf', `${name}: taken after the start's end (${short(again.rec)}, ${shown()})`);
  } finally { S.s.close(); }
  const C = await open(`${MODEL}-eye-control`, 'pairing-unchecked');
  try {
    const x = C.run(...to, 'wait:1000'), eye = C.run('switch:eye=1');
    ok(x.rec.ok && !eye.rec.ok && !why.test(eye.rec.error) && C.s.player.phase === 'error', `${name}, control: the switch tried ends the session (${short(eye.rec)}, ${C.s.player.phase})`);
  } finally { C.s.close(); }
  return r;
}

export async function offSession() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-off`);
  try {
    const x = S.run(...PAIR, 'wait:1000'), off = S.run('power:off'), ns = S.steps.at(-1).power_off?.shutdown_wait_ns;
    ok(x.rec.ok && x.wifi.length === 2 && off.rec.ok && S.s.player.session === null && ns > 2e9 && ns < 5e9,
      `Start Pairing, the lever's off in its 5 s: off after the start's answer (${short(x.rec)}; ${short(off.rec)}; shutDown ${ns / 1e6} ms on; ${JSON.stringify(x.wifi)})`);
  } finally { S.s.close(); }
  return r;
}

export async function ackSetup(to) {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-Device Connection`);
  try {
    const x = S.run(...to);
    ok(!x.rec.ok && x.rec.token === 'ok' && /S-WIFIMNGR: connectBle \(TRA \d+, kind 0, wait 0\) .*is not the pairing's start/.test(x.rec.error) && x.wifi.length === 0,
      `Device Connection: its start stops the session by name (${short(x.rec)}; ${JSON.stringify(x.wifi)})`);
  } finally { S.s.close(); }
  return r;
}

export async function ackOff({ to }) {
  const name = 'Start Pairing', { MODEL, ok, r } = await tester();
  for (const mutant of [null, 'no-wifimngr']) {
    const S = await open(`${MODEL}-off${mutant ? '-control' : ''}`, mutant);
    try {
      const x = S.run(...to, 'wait:1000'), due = S.app.wifi_due.map((a) => a.due), off = S.run('power:off'), cut = off.rec.supply_cut?.lab_ns;
      const right = mutant ? due.length === 0 && !cut : due.length === 1 && cut?.[1] >= due[0] && cut[1] - due[0] < 0.5e9 && cut[1] - cut[0] > 2e9;
      ok(x.rec.ok && off.rec.ok && S.s.player.session === null && right,
        `${name}, the lever's off in its 5 s${mutant ? ', control: no save' : ": off after the start's end"} (${short(x.rec)}; ${short(off.rec)}; due ${due}, off and cut ${cut})`);
    } finally { S.s.close(); }
  }
  return r;
}

export async function wifiStuck() {
  const { MODEL } = await import('../src/fw/model.mjs'), out = { checks: 0, bad: [] }, pair = ACK_PAIR[MODEL], setup = ACK_SETUP[MODEL];
  const parts = !pair && !setup ? [pairSession, setupSession, offSession, () => eyeSession(PAIR)]
    : [...(pair ? [() => ackSession(pair)] : []), ...(ACK_OFF.includes(MODEL) ? [() => ackOff(pair), () => eyeSession(pair.to)] : []), ...(setup ? [() => ackSetup(setup)] : [])];
  for (const f of [wifiUnits, ...parts]) { const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await wifiStuck();
  console.log(`wireless rows without a radio: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
