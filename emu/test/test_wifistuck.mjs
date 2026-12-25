// The wireless rows of the menu without a radio (S-WIFIMNGR, src/lab/camapp.mjs; docs/hle-gaps/4.10.md 4.10.7):
// Wireless Shutter Setting > Start Pairing and Device Connection's setup ask the wireless manager for Bluetooth, whose
// task no session runs. Sessions with no kept state (--nvram off) on the process's model (bin/test.mjs: E143 here,
// E146 and E147 in children):
//   wifiUnits    (firmware-free) what the stand-in answers to the manager's commands: a Bluetooth start -102 after 5 s,
//                a stop 0 at once; Wi-Fi's start, a start without its parameter block and a message of another length
//                have no answer and stop the session by name
//   pairSession  Start Pairing shows its page; the start's failure ends it and the shooting screen comes back; a second
//                pairing does the same; MENU opens the menu
//   setupSession the setup's last OK shows its page, and the failure ends it the same way
//   offSession   the power lever's off while the page is up: the application's shutDown comes after the failed start's
//                answer, 5 s on, and the power-off runs to its end
//   control      with the mutant no-wifimngr (the ready byte left alone) the GUI stays in ID_ST_BLACK_SCREEN after both
//                rows' last OK, and MENU does nothing
//   node emu/test/test_wifistuck.mjs   (OM_EMU_MODEL=E146 or E147 for those; exit 1 on a failure)
import path from 'node:path';

const J = path.resolve(new URL('..', import.meta.url).pathname);
export const WIFI_BODIES = ['E146', 'E147'];
const PAIR = ['menu', 'right', 'right', 'right', 'down', 'down', 'ok', 'ok'];
const SETUP = ['menu', 'right', 'right', 'right', 'down', 'down', 'down', 'ok', 'ok', 'ok', 'ok'];
const MENU = 'SS_MENU/ID_ST_MENU', STUCK = 'SS_COMMON/ID_ST_BLACK_SCREEN';

const tester = async () => {
  const { MODEL } = await import('../src/fw/model.mjs'), bad = [], r = { checks: 0, bad };
  return { MODEL, r, ok: (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); } };
};
const short = (rec) => `${rec?.token}: ${String(rec?.error ?? 'ok').slice(0, 300)}, ${rec?.gui}`;

export async function wifiUnits() {
  const { ok, r } = await tester();
  const { wifi_rule, CamApp } = await import('../src/lab/camapp.mjs');
  const is = (words, want) => { const a = wifi_rule(words); return JSON.stringify(a && [a.command, a.param, a.result, a.after]) === JSON.stringify(want); };
  ok(is([0, 0, 2, 0x1000], [2, 0x1000, -102, 5e9]) && is([0, 0, 0x01000002, 0x1000], [2, 0x1000, -102, 5e9]), `a Bluetooth start: ${JSON.stringify(wifi_rule([0, 0, 2, 0x1000]))}`);
  ok(is([0, 0, 0xFF000003, 0], [3, 0, 0, 0]), `a Bluetooth stop: ${JSON.stringify(wifi_rule([0, 0, 0xFF000003, 0]))}`);
  ok([[0, 0, 0, 0x1000], [0, 0, 1, 0], [0, 0, 2, 0], [5, 0, 3, 0], null].every((w) => wifi_rule(w) === null), 'Wi-Fi\'s start and stop, a start without its block, a message with a reply queue and none have no answer');
  // the stop by name: a post of Wi-Fi's start (command 0) as the queue's hook hands it over
  const at = { 0x100: 0, 0x104: 0, 0x108: 0, 0x10C: 0x1000 }, bytes = Uint8Array.of(0, 1, 0, 0, 16, 0, 0, 0);
  const app = { s: { lab: { sim: { read: () => bytes, u32: (a) => at[a] }, lab_time: () => 7 } }, wifi_due: [], wifi_requests: 0, log: [] };
  const post = () => { try { CamApp.prototype.wifi_post.call(app, { a0: 0, mdr: 0x60000000 }); return 'taken'; } catch (e) { return e.message; } };
  const said = post();
  ok(/^S-WIFIMNGR: the wireless manager was sent command 0 .*no wireless module/.test(said) && app.wifi_due.length === 0, `Wi-Fi's start stops by name: ${said}`);
  at[0x108] = 2;
  ok(post() === 'taken' && app.wifi_due.length === 1 && app.wifi_due[0].due === 5e9 + 7 && app.wifi_requests === 1, `a Bluetooth start is due in 5 s: ${JSON.stringify(app.wifi_due)}`);
  return r;
}

async function open(name, mutant = null) {
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ settle: 450, nvram: 'off', out: path.join(J, 'out/test-wifistuck', `${name}-${process.pid}`), say: () => {} });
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
  return { s, run, steps };
}
// the log of one failed start: the start, its answer after 5 s, the application's stop and its answer
const FAILED = [/^WIFI_MNGR command 2 \(Bluetooth start\): result -102 in 5000 ms$/, /^Bluetooth off, result -102 \(command 2\)/, /^WIFI_MNGR command 3 \(Bluetooth stop\): result 0 in 0 ms$/, /^Bluetooth off, result 0 \(command 3\)/];
const failed = (log) => log.length === FAILED.length && FAILED.every((re, k) => re.test(log[k]));

async function rowSession(name, tokens, page, again) {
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
    if (again) {
      // the menu opens on the row it was left on
      const y = S.run('ok', 'ok'), e2 = S.run('wait:6000'), m2 = S.run('menu', 'wait:500');
      ok(y.rec.ok && page.every((t) => y.texts.some((z) => z?.startsWith(t))) && failed([...y.wifi, ...e2.wifi]) && m2.rec.gui === MENU,
        `${name}: a second start fails the same way (${short(y.rec)}; ${JSON.stringify([...y.wifi, ...e2.wifi])}; ${short(m2.rec)})`);
    }
    ok(S.s.summary().stand_ins.includes('S-WIFIMNGR'), `${name}: S-WIFIMNGR is listed`);
  } finally { S.s.close(); }
  const C = await open(`${MODEL}-${name}-control`, 'no-wifimngr');
  try {
    const x = C.run(...tokens, 'wait:6000'), m = C.run('menu', 'wait:1000');
    ok(x.rec.ok && m.rec.ok && x.rec.gui === STUCK && m.rec.gui === STUCK && x.wifi.length === 0, `${name}, control: without the stand-in the GUI stays in ${STUCK} (${short(x.rec)}; ${short(m.rec)})`);
  } finally { C.s.close(); }
  return r;
}
export const pairSession = () => rowSession('Start Pairing', PAIR, ['Pairing in progress.'], true);
export const setupSession = () => rowSession('Device Connection', SETUP, ['Initiating...'], false);

export async function offSession() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-off`);
  try {
    const x = S.run(...PAIR, 'wait:1000'), off = S.run('power:off'), ns = S.steps.at(-1).power_off?.shutdown_wait_ns;
    ok(x.rec.ok && x.wifi.length === 2 && off.rec.ok && S.s.player.session === null && ns > 2e9 && ns < 5e9,
      `Start Pairing, the lever's off in its 5 s: off after the start's answer (${short(x.rec)}; ${short(off.rec)}; shutDown ${ns / 1e6} ms on; ${JSON.stringify(x.wifi)})`);
  } finally { S.s.close(); }
  return r;
}

export async function wifiStuck() {
  const out = { checks: 0, bad: [] };
  for (const f of [wifiUnits, pairSession, setupSession, offSession]) { const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await wifiStuck();
  console.log(`wireless rows without a radio: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
