// The wireless rows of the menu without a radio (S-WIFIMNGR, src/lab/camapp.mjs; docs/hle-gaps/4.10.md 4.10.7, 4.10.12,
// 4.10.17): Wireless Shutter Setting > Start Pairing and Device Connection's setup ask the wireless manager for Bluetooth, whose
// task no session runs. Sessions with no kept state (--nvram off) on the process's model (bin/test.mjs: E143 here,
// the others in children):
//   wifiUnits    (firmware-free) what the stand-in answers to the manager's commands: a Bluetooth start -102 after 5 s,
//                the setup's (mode 0x10 or 0x100) on at once, a stop 0 at once or after the start's 5 s; Wi-Fi's start
//                the callback of an access point that is up (A-WIFIAP; refused: the failure's two) from its parameter
//                block, its stop kind 3's; a start without its block, another command and a message of another length have
//                no answer and stop the session by name. Under S-TRAACK, what follows connectBle and disconnectBle: the
//                pairing's end after 5 s, the setup's Bluetooth on at once, the stop's end after either, and by name a
//                start of another kind, a start that waits and a waiting stop in a start
//   qrUnits      (firmware-free) S-QRPAGE: what a background draw asks (qrAsked), and the page painted (qrPage): white
//                between its two bars, the code's modules in the middle of the rectangle
// E143, E146 and E147 (control camapp 3):
//   pairSession  Start Pairing shows its page; the start's failure ends it and the shooting screen comes back; a second
//                pairing does the same; MENU opens the menu
//   setupSession the setup's last OK shows the page with the QR code's text, which stays; MENU stops Wi-Fi and the
//                Bluetooth, the shooting screen comes back and MENU opens the menu. With the mutant wifi-refused Wi-Fi's
//                start fails and the application ends the page itself, and with the failure's second callback (kind 3,
//                event 0x41c0004) left out it stays and MENU does nothing (4.10.15's table)
//   offSession   the power lever's off while the page is up: the application's shutDown comes after the failed start's
//                answer, 5 s on, and the power-off runs to its end
//   control      with the mutant no-wifimngr (the ready byte left alone) the GUI stays in ID_ST_BLACK_SCREEN after both
//                rows' last OK, and MENU does nothing
// E137 to E142, E144, E145 and E148 (control camapp 1, where S-TRAACK answers the transactions):
//   ackSession   Start Pairing on E144, E145 and E148 (the others have no such row): its page; MENU opens nothing in the
//                5 s; the start's end and the stop's come from the stand-in, the application's Bluetooth state (BLE_STATE)
//                is 1 until then and 0 after; MENU opens the menu; a second start ends the same way. The control: with the
//                mutant no-wifimngr the state stays 1 and MENU does nothing
//   ackSetup     Device Connection's setup: the page with the QR code, which reads as the text the lab logs (qrRead: the
//                standard's own way back, without the firmware's); no key but MENU does anything; MENU ends it, MENU
//                opens the menu. With no-qrpage the display is another one, with no-wifimngr the page stays at "Initiating"
//                and MENU does nothing; on E148 wifi-refused ends it by itself
//   ackOff       on E148 and E144, whose power-off the lab follows to the supply's cut (SupplyCut): the lever's off while
//                the page is up, the pairing's and the setup's. The application's save, and the cut, come after the
//                start's end; with the mutant neither comes (the pairing's)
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
const ACK_SETUP = { E148: SETUP, E144: ['menu', ...down(3), 'right', ...down(5), 'ok', 'ok', 'ok', 'ok'], E145: ['menu', ...DEVICE], E142: DEVICE, E140: DEVICE, E137: DEVICE, E139: ['menu', ...down(3), 'right', 'up', 'ok', 'ok', 'ok', 'ok'] };
const ACK_OFF = ['E148', 'E144'];
// the application's word of its Bluetooth state (D: the one its updateBleState writes, E148 0x50cf03a7 `mov
// d2,(0x61e49268)`; E145 the one its readers test, 0x50c0a244): 0 off, 1 starting
const BLE_STATE = { E144: 0x61E488A0, E145: 0x61A3D0F8, E148: 0x61E49268 };

const tester = async () => {
  const { MODEL } = await import('../src/fw/model.mjs'), bad = [], r = { checks: 0, bad };
  return { MODEL, r, ok: (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); } };
};
const short = (rec) => `${rec?.token}: ${String(rec?.error ?? 'ok').slice(0, 300)}, ${rec?.gui}`;

// A QR code of 33 x 33 modules (version 4) read back by ISO 18004, not by the firmware's code: {text, level, clean: its
// blocks have no error}, or null where the format is none of the standard's. modules: a byte a module, 0 white
const QR_BLOCKS = { L: [[80, 20]], M: [[32, 18], [32, 18]], Q: [[24, 26], [24, 26]], H: [[9, 16], [9, 16], [9, 16], [9, 16]] };
const QR_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
export function qrRead(modules, side = 33) {
  const at = (r, c) => (modules[r * side + c] ? 1 : 0), masks = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2];
  // the format's 15 bits beside the first finder: 5 of data (the level, the mask) and their BCH remainder
  const spots = [...[0, 1, 2, 3, 4, 5, 7, 8].map((c) => [8, c]), [7, 8], ...[5, 4, 3, 2, 1, 0].map((r) => [r, 8])];
  const format = spots.reduce((v, [r, c]) => v << 1 | at(r, c), 0) ^ 0x5412, five = format >> 10;
  let rest = five << 10;
  for (let k = 14; k >= 10; k--) if (rest >> k & 1) rest ^= 0x537 << (k - 10);
  if (side !== 33 || rest !== (format & 0x3FF)) return null;
  const level = 'MLHQ'[five >> 3], mask = masks[five & 7];
  // the modules that hold data: not the finders with the format beside them, the timing lines and the one alignment mark
  const taken = (r, c) => (r < 9 && (c < 9 || c > 24)) || (r > 24 && c < 9) || r === 6 || c === 6 || (Math.abs(r - 26) < 3 && Math.abs(c - 26) < 3);
  const words = [];
  let bits = 0, n = 0;
  for (let right = 32, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let k = 0; k < 33; k++) for (const c of [right, right - 1]) {
      const r = up ? 32 - k : k;
      if (taken(r, c)) continue;
      bits = bits << 1 | at(r, c) ^ (mask(r, c) === 0 ? 1 : 0);
      if (++n % 8 === 0) { words.push(bits & 0xFF); bits = 0; }
    }
  }
  const blocks = QR_BLOCKS[level].map(() => []), [[data, ecc]] = QR_BLOCKS[level];
  words.slice(0, 100).forEach((w, k) => blocks[k % blocks.length].push(w));
  // each block's syndromes in the field of 0x11D
  const times = (a, b) => { let v = 0; for (let k = 7; k >= 0; k--) { v = v << 1 ^ (v >> 7 ? 0x11D : 0); if (b >> k & 1) v ^= a; } return v; };
  let clean = true;
  for (const b of blocks) for (let k = 0, x = 1; k < ecc; k++, x = times(x, 2)) if (b.reduce((v, w) => times(v, x) ^ w, 0)) clean = false;
  const stream = blocks.flatMap((b) => b.slice(0, data)).map((w) => w.toString(2).padStart(8, '0')).join('');
  let p = 0, text = '';
  const take = (k) => { const v = parseInt(stream.slice(p, p + k) || '0', 2); p += k; return v; };
  for (let mode = take(4); mode && p < stream.length; mode = take(4)) {
    const count = mode === 1 ? take(10) : mode === 2 ? take(9) : mode === 4 ? take(8) : NaN;
    if (!(count >= 0)) return { text: null, level, clean };
    if (mode === 4) for (let k = 0; k < count; k++) text += String.fromCharCode(take(8));
    if (mode === 2) for (let k = 0; k < count; k += 2) { const v = take(count - k > 1 ? 11 : 6); text += count - k > 1 ? QR_CHARS[Math.floor(v / 45)] + QR_CHARS[v % 45] : QR_CHARS[v]; }
    if (mode === 1) for (let k = 0; k < count; k += 3) { const m = Math.min(3, count - k); text += String(take([0, 4, 7, 10][m])).padStart(m, '0'); }
  }
  return { text, level, clean };
}

export async function qrUnits() {
  const { ok, r } = await tester(), { qrAsked, qrPage } = await import('../src/lab/qrpage.mjs');
  // E148's request: 720 x 480, the rectangle 480 to 689 by 84 to 293
  const words = new Map([[16, 1], [56, 719], [60, 479], [64, 480], [68, 84], [88, 689], [92, 293], [96, 0x10003]]), ask = () => qrAsked((a) => words.get(a - 0x1000) ?? 0, 0x1000);
  const asked = ask();
  ok(JSON.stringify(asked) === JSON.stringify({ set: 3, screen: [720, 480], rect: [480, 84, 210, 210] }), `qrAsked: ${JSON.stringify(asked)}`);
  words.set(16, 0);
  ok(ask() === null, 'a background draw without a code asks for none');
  // a code of 21 modules, black at its two corners: at 6 lines a module 126 x 126, from (522, 126)
  const modules = new Uint8Array(21 * 21), q = { words: [1, 4, 0, 2, 6], scale: 1 };
  modules[0] = modules[440] = 1;
  const page = qrPage([720, 480], asked, { side: 21, modules }, q), y = (r2, c) => page[r2][2 * c], black = page.flatMap((row, k) => [...row.keys()].filter((x) => x % 2 === 0 && row[x] === 0 && k >= 50 && k < 430));
  ok(page.length === 480 && page.every((x) => x.length === 1440 && x[1] === 128) && y(49, 0) === 0 && y(50, 0) === 255 && y(429, 700) === 255 && y(430, 0) === 28, `the page's bars: ${[49, 50, 429, 430].map((k) => y(k, 0))}`);
  ok(black.length === 72 && y(126, 522) === 0 && y(131, 527) === 0 && y(125, 522) === 255 && y(126, 528) === 255 && y(251, 647) === 0 && y(252, 647) === 255, `the code's place: ${black.length} black`);
  // a pixel twice as high as it is wide, E145's: the code twice as wide, at 1 / 1.5
  const wide = qrPage([1440, 480], { ...asked, screen: [1440, 480], rect: [960, 84, 420, 210] }, { side: 21, modules }, { words: [1, 4, 0, 2, 10], scale: 1.5 }, 0.5);
  const rowOf = wide.findIndex((x, k) => k >= 50 && x.some((v, c) => c % 2 === 0 && v === 0)), run = [...wide[rowOf].keys()].filter((x) => x % 2 === 0 && wide[rowOf][x] === 0).length;
  ok(rowOf === 119 && run === 14, `the code on pixels twice as high: from line ${rowOf}, ${run} pixels a module`);
  const none = qrPage([720, 480], asked, { why: 'x' }, q);
  ok(none[200].every((v, k) => v === (k % 2 ? 128 : 255)), 'without its code the page is white');
  return r;
}

export async function wifiUnits() {
  const { ok, r } = await tester();
  const { wifi_rule, ble_rule, CamApp } = await import('../src/lab/camapp.mjs');
  const BLE_FAIL = [['ble_off', -102, 5e9]], is = (words, mode, want) => { const a = wifi_rule(words, mode); return JSON.stringify(a && [a.command, a.param, a.answers]) === JSON.stringify(want); };
  ok(is([0, 0, 2, 0x1000], 0x40, [2, 0x1000, BLE_FAIL]) && is([0, 0, 0x01000002, 0x1000], 0x80, [2, 0x1000, BLE_FAIL]), `a Bluetooth start: ${JSON.stringify(wifi_rule([0, 0, 2, 0x1000], 0x40))}`);
  ok([0x10, 0x100].every((mode) => is([0, 0, 2, 0x1000], mode, [2, 0x1000, [['ble_on', 0, 0]]])), `the setup's Bluetooth start is on at once: ${JSON.stringify(wifi_rule([0, 0, 2, 0x1000], 0x10))}`);
  ok(is([0, 0, 0xFF000003, 0], 0, [3, 0, [['ble_off', 0, 0]]]), `a Bluetooth stop: ${JSON.stringify(wifi_rule([0, 0, 0xFF000003, 0]))}`);
  ok(is([0, 0, 0, 0x1000], 0x10, [0, 0x1000, [[0, 0, 0]]]) && is([0, 0, 0xFF000001, 0], 0, [1, 0, [[3, 0, 0]]]), `Wi-Fi's start comes up, its stop is answered: ${JSON.stringify([wifi_rule([0, 0, 0, 0x1000], 0x10), wifi_rule([0, 0, 0xFF000001, 0])])}`);
  ok(JSON.stringify(wifi_rule([0, 0, 0, 0x1000], 0x10, false)?.answers) === '[[6,0,0],[3,0,0]]' && wifi_rule([0, 0, 0xFF000001, 0], 0, false)?.answers.length === 1, 'an access point that is refused gives the failure\'s two callbacks');
  ok([[0, 0, 0, 0], [0, 0, 0x02000000, 0x1000], [0, 0, 4, 0], [0, 0, 2, 0], [5, 0, 3, 0], null].every((w) => wifi_rule(w) === null), 'a start without its block, Wi-Fi\'s start in the manager\'s third state, another command, a message with a reply queue and none have no answer');
  // posts as the queue's hook hands them over: another command stops by name, a start's block gives the callbacks
  const at = { 0x100: 0, 0x104: 0, 0x108: 6, 0x10C: 0x1000, 0x1098: 0xAA0010, 0x10AC: 0x11, 0x10B8: 0x33, 0x10C4: 0x66 }, bytes = Uint8Array.of(0, 1, 0, 0, 16, 0, 0, 0);
  const app = { s: { lab: { sim: { read: () => bytes, u32: (a) => at[a] }, lab_time: () => 7 } }, wifi: { ble_off: 0x2000 }, wifi_due: [], wifi_radio: 0, wifi_callbacks: null, wifi_requests: 0, log: [] };
  const post = (command) => { at[0x108] = command; try { CamApp.prototype.wifi_post.call(app, { a0: 0, mdr: 0x60000000 }); return 'taken'; } catch (e) { return e.message; } };
  const said = post(6);
  ok(/^S-WIFIMNGR: the wireless manager was sent command 6 .*no wireless module/.test(said) && app.wifi_due.length === 0, `another command stops by name: ${said}`);
  const due = () => JSON.stringify(app.wifi_due.splice(0).map((x) => [x.command, x.param, x.to, x.result, x.due]));
  const got = [post(2), due(), post(0), due(), JSON.stringify(app.wifi_callbacks)];
  at[0x10C] = 0;
  got.push(post(0xFF000003), due());
  ok(JSON.stringify(got) === JSON.stringify(['taken', '[[2,4096,"ble_on",0,7]]', 'taken', '[[0,4096,0,0,7]]', '[[0,17],[6,102],[3,51]]', 'taken', `[[3,0,"ble_off",0,${5e9 + 7}]]`]) && app.wifi_requests === 3,
    `the setup's start, Wi-Fi's start, and a stop that waits for the module's answer: ${JSON.stringify(got)}`);
  app.wifi.ble_off = null;
  const other = post(0xFF000003);
  ok(/^S-WIFIMNGR: the wireless manager was sent command 3 /.test(other) && app.wifi_due.length === 0 && app.wifi_requests === 3, `a body without the Bluetooth's callbacks (E137 to E142): a Bluetooth command stops by name: ${other}`);
  // under S-TRAACK: connectBle (kind, wait) and disconnectBle (wait) at the exec, the request's arguments from +32
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const rules = [[true, 0, true], [false, 0], [false, 1], [true, 1, true], [true, 0, false], [true, 0, false, true], [true, 1, false, true]].map((x) => ble_rule(...x));
  ok(same(rules, [{ event: true, after: 5e9 }, { event: true, after: 0 }, { event: false, after: 0 }, null, null, { event: true, after: 0, on: true }, null]), `ble_rule: ${JSON.stringify(rules)}`);
  const asks = (mutant, ...list) => {
    const args = {}, a2 = { s: { lab: { mutant, sim: { u32: (a) => args[a] }, lab_time: () => 7 } }, ble: { start: 10, stop: 11, pairing: 5, event: 292, on: { event: 291, prop: null } }, wifi_due: [], wifi_radio: 0, wifi_requests: 0, log: [] };
    let said = null;
    for (const [id, ...v] of list) {
      v.forEach((x, k) => { args[0x120 + k * 4] = x; });
      try { CamApp.prototype.wifi_ask.call(a2, id, 0x100, 0x60000000); } catch (e) { said = e.message; }
    }
    return { due: a2.wifi_due.map((x) => [x.event, x.due]), n: a2.wifi_requests, said };
  };
  const both = asks(null, [10, 5, 0], [11, 0], [12, 0]), idle = asks(null, [11, 1], [11, 0]), waits = asks(null, [10, 1, 1]), kind2 = asks(null, [10, 2, 0]), setup = asks(null, [10, 0, 0]), during = asks(null, [10, 5, 0], [11, 1]), off = asks('no-wifimngr', [10, 5, 0]);
  ok(same(both, { due: [[true, 5e9 + 7], [true, 5e9 + 7]], n: 2, said: null }), `a start and a stop in it end in turn, another transaction is left alone: ${JSON.stringify(both)}`);
  ok(same(idle, { due: [[false, 7], [true, 7]], n: 2, said: null }), `a stop that waits has no event, another has: ${JSON.stringify(idle)}`);
  ok(waits.n === 0 && /^S-WIFIMNGR: connectBle \(TRA 10, kind 1, wait 1\) .*waits for the Bluetooth to start/.test(waits.said), `a start that waits stops by name: ${waits.said}`);
  ok(kind2.n === 0 && kind2.due.length === 0 && /^S-WIFIMNGR: connectBle \(TRA 10, kind 2, wait 0\) .*is neither the pairing's start nor the setup's/.test(kind2.said), `a start of another kind stops by name: ${kind2.said}`);
  ok(same(setup, { due: [[true, 7]], n: 1, said: null }), `the setup's start is on at once: ${JSON.stringify(setup)}`);
  const radio = { s: { lab: { mutant: null, sim: { u32: () => 0 }, lab_time: () => 7 } }, ble: { start: 10, stop: 11, pairing: 5, event: 292, on: { event: 291, prop: null } }, wifi_due: [], wifi_radio: 0, wifi_requests: 0, log: [] };
  CamApp.prototype.wifi_ask.call(radio, 10, 0x100, 0x60000000);
  radio.wifi_due.length = 0;                                                          // its end has come; the module's own answer has not
  CamApp.prototype.wifi_ask.call(radio, 11, 0x100, 0x60000000);
  ok(same(radio.wifi_due.map((x) => [x.event, x.on ?? null, x.due]), [[true, null, 5e9 + 7]]), `the stop after it waits for the module's answer to the start: ${JSON.stringify(radio.wifi_due)}`);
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

// the setup's log: the Bluetooth on at once, Wi-Fi's start, and from MENU the application's two stops, the Bluetooth's
// held until the module has answered its start; refused: the failure's two callbacks, then the same stops
const BLE_ON = [/^WIFI_MNGR command 2 \(Bluetooth start\): on, result 0 in 0 ms$/, /^Bluetooth on, result 0 \(command 2\)/], SEEDED = /^the random generator set up/;
const WIFI_UP = [/^WIFI_MNGR command 0 \(Wi-Fi start\): kind 0, result 0 in 0 ms$/, /^Wi-Fi up, result 0 \(command 0\)/];
const WIFI_REFUSED = [/^WIFI_MNGR command 0 \(Wi-Fi start\): kind 6, result 0 in 0 ms; kind 3, result 0 in 0 ms$/, /^Wi-Fi failed, result 0 \(command 0\)/, /^Wi-Fi stopped, result 0 \(command 0\)/];
const WIFI_STOPPED = [/^WIFI_MNGR command 1 \(Wi-Fi stop\): kind 3, result 0 in 0 ms$/, /^Wi-Fi stopped, result 0 \(command 1\)/];
const BLE_STOPPED = [/^WIFI_MNGR command 3 \(Bluetooth stop\): result 0 in \d+(\.\d+)? ms$/, /^Bluetooth off, result 0 \(command 3\)/];
const READY = /ready byte set/, QR_TEXT = /^Scan the QR code, using/;
const reads = (log, want) => { const l = log.filter((x) => !SEEDED.test(x) && !/callbacks set up/.test(x)); return l.length === want.length && want.every((re, k) => re.test(l[k])); };
export async function setupSession() {
  const name = 'Device Connection', { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-${name}`);
  try {
    const x = S.run(...SETUP, 'wait:300'), stay = S.run('left', 'info', 'wait:5500');
    ok(x.rec.ok && x.rec.gui !== STUCK && x.texts.some((t) => QR_TEXT.test(t)) && reads(x.wifi, [READY, ...BLE_ON, ...WIFI_UP]), `${name}: the last OK shows the page of the QR code (${short(x.rec)}; ${JSON.stringify([...new Set(x.texts)].slice(-6))}; ${JSON.stringify(x.wifi)})`);
    ok(stay.rec.ok && stay.rec.frame === x.rec.frame && stay.wifi.length === 0, `${name}: the page stays (${short(stay.rec)}, frames ${x.rec.frame} ${stay.rec.frame}; ${JSON.stringify(stay.wifi)})`);
    ok(x.wifi.some((l) => SEEDED.test(l)) === (MODEL !== 'E143'), `${name}: the random generator of the password is set up where the body has one (${JSON.stringify(x.wifi)})`);
    const end = S.run('menu', 'wait:500');
    ok(end.rec.ok && end.rec.frame !== x.rec.frame && reads(end.wifi, [...WIFI_STOPPED, ...BLE_STOPPED]), `${name}: MENU stops both (${short(end.rec)}; ${JSON.stringify(end.wifi)})`);
    const menu = S.run('menu', 'wait:500');
    ok(menu.rec.ok && menu.rec.gui === MENU, `${name}: MENU opens the menu (${short(menu.rec)})`);
    const used = S.s.summary().stand_ins;
    ok(['S-WIFIMNGR', 'A-WIFIAP'].every((l) => used.includes(l)) && !used.includes('S-QRPAGE'), `${name}: its stand-ins are listed, the lab's page is not (${used.filter((l) => /WIFI|QR/.test(l)).join(' ')})`);
  } finally { S.s.close(); }
  const R = await open(`${MODEL}-${name}-refused`, 'wifi-refused');
  try {
    const x = R.run(...SETUP), end = R.run('wait:6000'), log = [...x.wifi, ...end.wifi], menu = R.run('menu', 'wait:500');
    ok(end.rec.ok && end.rec.frame !== x.rec.frame && reads(log, [READY, ...BLE_ON, ...WIFI_REFUSED, ...WIFI_STOPPED, ...BLE_STOPPED]) && menu.rec.gui === MENU,
      `${name}, control: a refused start ends it by itself (${short(end.rec)}, frames ${x.rec.frame} ${end.rec.frame}; ${short(menu.rec)}; ${JSON.stringify(log)})`);
  } finally { R.s.close(); }
  const K = await open(`${MODEL}-${name}-kind6`, 'wifi-refused');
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

// the setup's log under S-TRAACK: the transaction and its end at once, then the manager's two commands as above
const ACK_ON = [/^connectBle \(TRA \d+, kind 0, wait 0\): event \d+ in 0 ms$/, /^Bluetooth on: .*event \d+ to the application \(connectBle /, READY];
const ACK_OFF_LOG = [/^disconnectBle \(TRA \d+, wait 0\): event \d+ in \d+(\.\d+)? ms$/, /^Bluetooth off: .*event \d+ to the application \(disconnectBle /];
export async function ackSetup(to) {
  const name = 'Device Connection', { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-${name}`);
  let shown = null;
  try {
    const x = S.run(...to, 'wait:300'), page = S.app.qr_page, code = page?.code, back = code?.modules ? qrRead(code.modules, code.side) : null;
    shown = x.rec.frame;
    ok(x.rec.ok && x.texts.some((t) => QR_TEXT.test(t)) && reads(x.wifi, [...ACK_ON, ...WIFI_UP]), `${name}: the last OK shows the page of the QR code (${short(x.rec)}; ${JSON.stringify([...new Set(x.texts)].slice(-6))}; ${JSON.stringify(x.wifi)})`);
    // the name and the passcode, the SSID and the password, each of the lab's own making: none is empty
    ok(/^OIS[23],/.test(code?.text ?? '') && !/,,|,$/.test(code.text) && back?.clean === true && back.text === code.text, `${name}: the code reads as its text (${JSON.stringify(code?.text ?? code?.why ?? null)}, read ${JSON.stringify(back)})`);
    if (code?.modules) {
      const wrong = code.modules.slice();
      wrong[33 * 20 + 20] ^= 1;
      ok(qrRead(wrong)?.clean === false, `${name}, control: a code with a module turned has an error`);
    }
    const stay = S.run('left', 'info', 'play', 's1', 'wait:300');
    ok(stay.rec.ok && stay.rec.frame === shown && stay.wifi.length === 0 && S.app.qr_page === page, `${name}: the page stays at the other keys (${short(stay.rec)}, frames ${shown} ${stay.rec.frame})`);
    const end = S.run('menu', 'wait:6000'), menu = S.run('menu', 'wait:500');
    ok(end.rec.ok && S.app.qr_page === null && reads(end.wifi, [...WIFI_STOPPED, ...ACK_OFF_LOG]), `${name}: MENU ends it (${short(end.rec)}; ${JSON.stringify(end.wifi)})`);
    ok(menu.rec.ok && menu.rec.gui === MENU, `${name}: MENU opens the menu (${short(menu.rec)})`);
    const used = S.s.summary().stand_ins;
    ok(['S-WIFIMNGR', 'A-WIFIAP', 'S-QRPAGE'].every((l) => used.includes(l)), `${name}: its stand-ins are listed (${used.filter((l) => /WIFI|QR/.test(l)).join(' ')})`);
  } finally { S.s.close(); }
  const dark = await open(`${MODEL}-${name}-dark`, 'no-qrpage');
  try {
    const x = dark.run(...to, 'wait:300');
    ok(x.rec.ok && x.texts.some((t) => QR_TEXT.test(t)) && x.rec.frame !== shown && dark.app.qr_pages === 0, `${name}, control: without S-QRPAGE the display is another (${short(x.rec)}, frames ${shown} ${x.rec.frame})`);
  } finally { dark.s.close(); }
  const C = await open(`${MODEL}-${name}-control`, 'no-wifimngr');
  try {
    const x = C.run(...to), y = C.run('wait:6000', 'menu', 'wait:1000');
    ok(x.rec.ok && y.rec.ok && !x.texts.some((t) => QR_TEXT.test(t)) && y.rec.frame === x.rec.frame && y.rec.gui !== MENU && y.wifi.length === 0, `${name}, control: without the stand-in it stays at its first page (${short(x.rec)}; ${short(y.rec)}, frames ${x.rec.frame} ${y.rec.frame})`);
  } finally { C.s.close(); }
  if (MODEL !== 'E148') return r;
  const R = await open(`${MODEL}-${name}-refused`, 'wifi-refused');
  try {
    const x = R.run(...to, 'wait:6000'), menu = R.run('menu', 'wait:500');
    ok(x.rec.ok && R.app.qr_pages === 0 && reads(x.wifi, [...ACK_ON, ...WIFI_REFUSED, ...WIFI_STOPPED, ...ACK_OFF_LOG]) && menu.rec.gui === MENU, `${name}, control: a refused start ends it by itself (${short(x.rec)}; ${short(menu.rec)}; ${JSON.stringify(x.wifi)})`);
  } finally { R.s.close(); }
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
  const S = await open(`${MODEL}-off-setup`);
  try {
    const x = S.run(...ACK_SETUP[MODEL], 'wait:1000'), page = S.app.qr_page, radio = S.app.wifi_radio, off = S.run('power:off'), cut = off.rec.supply_cut?.lab_ns;
    ok(x.rec.ok && page && off.rec.ok && S.s.player.session === null && cut?.[1] >= radio && cut[1] - radio < 0.5e9,
      `Device Connection, the lever's off in its page: off after the module's answer (${short(x.rec)}; ${short(off.rec)}; answer ${radio}, off and cut ${cut})`);
  } finally { S.s.close(); }
  return r;
}

export async function wifiStuck() {
  const { MODEL } = await import('../src/fw/model.mjs'), out = { checks: 0, bad: [] }, pair = ACK_PAIR[MODEL], setup = ACK_SETUP[MODEL];
  const parts = !pair && !setup ? [pairSession, setupSession, offSession, () => eyeSession(PAIR)]
    : [...(pair ? [() => ackSession(pair)] : []), ...(ACK_OFF.includes(MODEL) ? [() => ackOff(pair), () => eyeSession(pair.to)] : []), ...(setup ? [() => ackSetup(setup)] : [])];
  for (const f of [wifiUnits, qrUnits, ...parts]) { const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await wifiStuck();
  console.log(`wireless rows without a radio: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
