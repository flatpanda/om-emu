// The wireless manager natively on CPU 1 (--wifi native: src/lab/wifimgr.mjs, src/lab/a53node.mjs, src/dev/ca53.mjs;
// docs/hle-gaps/4.10.md 4.10.15, 4.10.18), sessions with no kept state on the process's model (bin/test.mjs: E143 here, E146 and
// E147 in children):
//   wifimgrUnits  (firmware-free) the A53's power words: the domain on and off in the driver's order, the A53 out of
//                 reset with the last write alone, a release with the domain off and a request out of order refused;
//                 the doorbells: bank 1's bits raise core 1's request alone and the acknowledge drops them, the A53's words
//                 of every bank and the second of bank 0 alone; a FIFO's messages over its end, and a full one;
//                 S-A53AP's answers and what it refuses
//   pairNative    Start Pairing: the manager sets its ready byte itself, SYS_CA53_start ends after the start-complete
//                 and SYS_CA53_stop after the stop doorbell; blebridge's -102 after 5 s ends the page as the stand-in's
//                 does (the same frames), MENU opens the menu, and a second pairing starts and stops the A53 again
//   offNative     the power lever's off in the 5 s: the A53 stops, then the camera's off ends
//   silentA53     control: without the start-complete the start's 10 s timer asks for the camera's restart, by its name
//   setupNative   Device Connection's setup reaches its last page, whose QR code, read from the picture, has the network
//                 name and the password the manager gave the A53's Wi-Fi daemon (S-A53AP); it stays over a heartbeat;
//                 MENU ends the access point and the A53; a second visit does the same, and the lever's off from the page
//   setupControl  control: with no wlan0 (OPEN's 19) the last page never comes, and the A53 stops
//   eyeNative     the eye sensor while Start Pairing's page is up is not taken, by name, and the session goes on: with
//                 the start's answer due, on E147 also between that and command 12; once the page has ended it is
//   switchOff     MODE_BLE_ALWAYS_OPERATE at 1, Device Connection opened and left, which asks for a switch of the
//                 Bluetooth's mode: without a peer it gets no permit, and the lever's off ends. Control: with the permit
//                 (the mutant switch-permit) E147 repeats its command 12 without an end and the off stops at its limit,
//                 by name; E143 and E146 fail once and switch off
//   permitControl control: without A-WIFIPERMIT the A53 starts and no Bluetooth start reaches its daemon
//   nativeRefused the option under control camapp 1, where S-TRAACK answers the transactions: refused at the start
//   node emu/test/test_wifimgr.mjs   (OM_EMU_MODEL=E146 or E147 for those; exit 1 on a failure)
import path from 'node:path';

const J = path.resolve(new URL('..', import.meta.url).pathname);
export const WIFIMGR_BODIES = ['E146', 'E147'];
const PAIR = ['menu', 'right', 'right', 'right', 'down', 'down', 'ok', 'ok'];
const SETUP = ['menu', 'right', 'right', 'right', 'down', 'down', 'down', 'ok', 'ok', 'ok', 'ok'];
const MENU = 'SS_MENU/ID_ST_MENU';
const tester = async () => {
  const { MODEL } = await import('../src/fw/model.mjs'), bad = [], r = { checks: 0, bad };
  return { MODEL, r, ok: (cond, what) => { r.checks++; if (!cond) bad.push(`${MODEL}: ${what}`); } };
};
const short = (rec) => `${rec?.token}: ${String(rec?.error ?? 'ok').slice(0, 400)}, ${rec?.gui}`;

export async function wifimgrUnits() {
  const { ok, r } = await tester();
  const { createMachine } = await import('../src/machine.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { Fifo } = await import('../src/lab/a53node.mjs');
  const m = createMachine({ rom: new Uint8Array(0x1000), insnLimit: 0, cores: { second: 2, more: [3, 1], quantum: 1000 } });
  m.stderr = () => {};
  const { ca53: p, intc } = m.devices, D = BOARD.ca53.domains, C = BOARD.ca53.clocks;
  const rd = (a) => p.read(a - D, a, 4), wr = (a, v) => p.write(a - D, a, v, 4), rc = (a) => p.read(a - C, a, 4), wc = (a, v) => p.write(a - C, a, v, 4);
  const no = (fn) => { try { fn(); return false; } catch { return true; } };
  // SYS_CA53_start's order (0x50064140, 0x5003bcd9): a release before the domain is on is refused
  const early = no(() => wc(C + 0x438, 0x37f3)), order = no(() => wr(D + 0x40, 4));
  wr(D + 0x48, rd(D + 0x48) | 4);
  const busy = rd(D + 0x4c), before = p.on;
  wr(D + 0x40, rd(D + 0x40) | 4); wr(D + 0x60, rd(D + 0x60) | 4);
  const done = rd(D + 0x54);
  wr(D + 0x54, 4);
  wc(C + 0x438, 1); wc(C + 0x43c, 0x80000002); wc(C + 0x43c, 0x8000003e); wc(C + 0x400, 0);
  const held = p.run;
  wc(C + 0x438, rc(C + 0x438) | 0x37f2);
  ok(early && order && busy === 0 && before === 0 && done === 4 && rd(D + 0x54) === 0 && p.on === 4 && !held && p.run && p.starts === 1 && rc(C + 0x43c) === 0x8000003e,
    `the A53 on: ${JSON.stringify({ early, order, busy, before, done, on: p.on, held, run: p.run, starts: p.starts })}`);
  wc(C + 0x438, 0);
  const reset = p.run;
  wr(D + 0x48, rd(D + 0x48) | 0x40);
  ok(!reset && p.on === 0 && rd(D + 0x4c) === 0 && p.offs === 1 && no(() => p.read(0x48, D + 0x48, 2)) && no(() => wr(D + 0x48, 0x100)), `the A53 off, another width and bit refused: ${JSON.stringify({ reset, on: p.on, offs: p.offs })}`);
  // the doorbells: IRQ 323 at level 4 in banks 0 and 1, as 0x50039e4b attaches it
  const B = BOARD.intc.bell, wb = (b, off, v) => intc.bankWrite(b, off, v, 4), asks = () => [m.devices.intc.presentedMask !== 0, m.cores.state(1).irqReq, m.cores.state(3).irqReq];
  wb(0, 4 * B.irq, 16); wb(1, 4 * B.irq, 16);
  const quiet = asks();
  wb(1, B.set, 0x4000);
  const rung = [asks(), intc.bankRead(1, B.set, 4)];
  wb(1, B.set, 0x100); wb(1, B.ack, 0x4000);
  const left = [asks(), intc.bankRead(1, B.set, 4)];
  wb(1, B.ack, 0x100);
  const gone = asks();
  wb(1, B.far, 0x4000); wb(0, B.far0, 0x8000);
  ok(JSON.stringify([quiet, rung, left, gone, intc.far, no(() => wb(1, B.far0, 1))]) === JSON.stringify([[false, false, false], [[false, true, false], 0x4000], [[false, true, false], 0x100], [false, false, false], 0xC000, true]),
    `the doorbells: ${JSON.stringify([quiet, rung, left, gone, intc.far])}`);
  // a FIFO of 24 bytes, from byte 18 on
  const mem = new Uint8Array(64), sim = { read: (a, n) => mem.slice(a, a + n), write: (a, b) => mem.set(b, a) }, f = new Fifo(sim, 8);
  f.put16(0, 0x2000); f.put16(2, 24); f.put16(4, 18); f.put16(6, 18);
  const sent = [f.push(27, Uint8Array.of(1, 0, 0, 0)), f.push(28, Uint8Array.from({ length: 14 }, (_, i) => i)), f.push(5, Uint8Array.of(9)), f.push(6, new Uint8Array(0))];
  const got = [f.pop(), f.pop(), f.pop()].map((x) => x && [x.port, [...x.data]]);
  ok(f.runs && JSON.stringify([sent, got]) === JSON.stringify([[true, true, false, false], [[27, [1, 0, 0, 0]], [28, [...Array(14).keys()]], null]]), `a FIFO's messages: ${JSON.stringify([sent, got])}`);
  // S-A53AP: a configuration, the access point up and down, and what it refuses by name
  const { AccessPoint } = await import('../src/lab/a53ap.mjs'), said = [], ap = new AccessPoint((t) => said.push(t));
  const cfg = (mode, channel, n = 352) => { const b = new Uint8Array(n); b[0] = mode; b.set(Buffer.from('NET'), 0x24); b.set(Buffer.from('12345678'), 0x48); b[0xcc] = channel; return b; };
  const none = new Uint8Array(0), ask = (cmd, d = none) => { try { const x = ap.command(cmd, d); return x.data ? [x.result, x.data.length] : x.result; } catch (e) { return /^S-A53AP: /.test(e.message) ? 'refused' : String(e); } };
  const first = [ask(2), ask(1, cfg(2, 1, 351)), ask(1, cfg(2, 1)), ask(3), ask(0x65), ask(0x131), ask(2), ask(0x65), ask(3), ask(0x131), ask(0x67), ask(4), ask(5), ask(4)];
  const other = [ask(1, cfg(1, 1)), ask(2), ask(3), ask(1, cfg(2, 0)), ask(3), ask(3), ask(6), ask(0x66)], none2 = new AccessPoint();
  none2.mutant = 'no-wlan'; none2.command(1, cfg(2, 1));
  ok(JSON.stringify([first, other, none2.command(2, none).result, none2.open]) === JSON.stringify([['refused', 'refused', 0, 'refused', 'refused', 1, 0, [0, 6], 0, 0, [0, 4], 'refused', 0, 0], [0, 0, 'refused', 0, 0, 'refused', 'refused', 'refused'], 19, false])
    && ap.config.ssid === 'NET' && ap.config.pass === '12345678' && said.includes('the access point "NET", channel 1: nothing is sent, and no phone can join it'), `S-A53AP: ${JSON.stringify([first, other, ap.config, said])}`);
  return r;
}

async function open(name, { wifi = 'native', mutant = null, a53 = null, goOn = false } = {}) {
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ settle: 450, nvram: 'off', wifi, goOn, out: path.join(J, 'out/test-wifimgr', `${name}-${process.pid}`), say: () => {} });
  if (s.failed) throw new Error(`${name}: the session's start: ${s.failed.message}`);
  const play = s.player.session, w = play.camapp.wifi_native;
  if (mutant) play.lab.mutant = mutant;
  if (a53) w.node.mutant = a53;
  const run = (...tokens) => {
    const n = play.steps.length;
    let rec = null;
    for (const t of tokens) { rec = s.step(t); if (!rec.ok) break; }
    const seen = play.steps.slice(n);
    return { rec, texts: seen.flatMap((x) => x.texts ?? []), wifi: seen.flatMap((x) => x.camapp ?? []).filter(([k]) => k === 'wifi').map(([, d]) => d) };
  };
  return { s, run, w, play };
}
const START = [/^A53 start: the A53 runs/, /^A53 to: node 1 port 27, 4 bytes: 01 00 00 00$/, /^A53 from: port 26, 8 bytes: 01/, /^A53 from: port 28, 56 bytes: 01 00 00 00 00 00 00 00 01 /];
// blebridge's -102, on E147 the start it asks for 1 s after it (command 12) and that one's -102, then the stop
const END = (model) => [/^A53 to: node 1 port 28, 56 bytes: 01 00 00 00 9a ff ff ff 01 /, ...(model === 'E147' ? [/^A53 from: port 28, 56 bytes: 0c 00 00 00 01 /, /^A53 to: node 1 port 28, 56 bytes: 0c 00 00 00 9a ff ff ff 01 /] : []),
  /^A53 stop: the stop doorbell$/];
const is = (log, want) => log.length === want.length && want.every((re, k) => re.test(log[k]));

export async function pairNative() {
  const { MODEL, ok, r } = await tester();
  const T = await open(`${MODEL}-pair-standin`, { wifi: 'stand-in' });
  let y, e2, other;
  try { y = T.run(...PAIR); e2 = T.run('wait:7000'); other = T.s.summary().stand_ins; } finally { T.s.close(); }
  const S = await open(`${MODEL}-pair`);
  try {
    const idle = S.w.ready(), node = S.w.node, times = [], ble = node.ble.bind(node);
    node.ble = (cmd, rec) => { const v = ble(cmd, rec); times.push([cmd, node.ble_due === null ? 0 : (node.ble_due - S.play.lab.lab_time()) / 1e6]); return v; };
    const x = S.run(...PAIR), up = [S.w.a53(), S.w.node.power.run];
    ok(x.rec.ok && idle === 0 && /^H-WIFISTART: .* its ready byte set by itself$/.test(x.wifi[0]) && is(x.wifi.slice(1), START) && x.texts.some((t) => t?.startsWith('Pairing in progress.')) && x.rec.frame === y.rec.frame,
      `Start Pairing starts the manager and the A53, on the stand-in's page (${short(x.rec)}; frames ${x.rec.frame} ${y.rec.frame}; ready ${idle}; ${JSON.stringify(x.wifi)})`);
    ok(JSON.stringify(up) === '[[1,1],true]', `SYS_CA53_start ended, the A53 up: ${JSON.stringify(up)}`);
    const end = S.run('wait:7000'), down = [S.w.a53(), S.w.node.power.run];
    ok(end.rec.ok && is(end.wifi, END(MODEL)) && JSON.stringify(down) === '[[0,0],false]' && end.rec.gui === e2.rec.gui && end.rec.frame !== x.rec.frame, `the failed start ends the page, SYS_CA53_stop ended (${short(end.rec)}; ${JSON.stringify(down)}; ${JSON.stringify(end.wifi)}; the stand-in's ${short(e2.rec)})`);
    // the ms of each command's answer: 50 tries on E143 and E146; 10 on E147, after 500 ms for the server in command 12
    ok(JSON.stringify(times) === (MODEL === 'E147' ? '[[1,1000],[12,1500]]' : '[[1,5000]]'), `the times of blebridge's answers: ${JSON.stringify(times)}`);
    const menu = S.run('menu', 'wait:500');
    ok(menu.rec.ok && menu.rec.gui === MENU, `MENU opens the menu (${short(menu.rec)})`);
    const again = S.run('ok', 'ok', 'wait:7000'), m2 = S.run('menu', 'wait:500');
    ok(again.rec.ok && is(again.wifi, [...START, ...END(MODEL)]) && m2.rec.gui === MENU && S.w.node.starts === 2 && S.w.node.stops === 2 && S.play.cpu1.problem() === null, `a second pairing does the same (${short(again.rec)}; ${JSON.stringify(again.wifi)}; ${short(m2.rec)})`);
    const used = S.s.summary().stand_ins;
    ok(['H-WIFISTART', 'A-WIFIPERMIT', 'S-CA53LOAD', 'S-A53ISC', 'A-A53NORADIO'].every((k) => used.includes(k) && !other.includes(k)) && !used.includes('S-WIFIMNGR') && other.includes('S-WIFIMNGR') && S.w.loads === 2 && S.w.permits > 0,
      `the stand-ins of each (${used.filter((k) => /WIFI|A53/.test(k))} / ${other.filter((k) => /WIFI|A53/.test(k))}; loads ${S.w.loads}, permits ${S.w.permits})`);
  } finally { S.s.close(); }
  return r;
}
export async function offNative() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-off`);
  try {
    const x = S.run(...PAIR, 'wait:1000'), off = S.run('power:off');
    ok(x.rec.ok && off.rec.ok && S.s.player.session === null && S.w.node.stops === 1, `the lever's off while the A53 starts: off after its stop (${short(x.rec)}; ${short(off.rec)}; stops ${S.w.node.stops})`);
  } finally { S.s.close(); }
  return r;
}
export async function eyeNative() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-eye`, { goOn: true });
  const page = /display switch refused: (a Bluetooth start \(Start Pairing\) has no answer|Start Pairing's page is up)/;
  try {
    const x = S.run(...PAIR), seen = [];
    // every 300 ms of the page: E143 5 s, E147 3.6 s with nothing due from 1 s to 2 s
    for (let k = 0; k < 40 && S.play.lab.panels.at(-1)?.[1] === 449; k++) {
      const due = S.w.node.ble_due !== null, eye = S.run('switch:eye=1');
      seen.push([due, !eye.rec.ok && page.test(eye.rec.error) && S.s.player.phase === 'running' && S.play.device === 'tft' ? 'refused' : short(eye.rec)]);
      if (S.s.player.phase !== 'running') break;
      S.run('wait:300');
    }
    ok(x.rec.ok && seen.length > 5 && seen.every(([, t]) => t === 'refused') && seen.some(([due]) => due) && (MODEL !== 'E147' || seen.filter(([due]) => !due).length >= 2), `the eye while the page is up (${short(x.rec)}; ${JSON.stringify(seen)})`);
    const after = S.s.player.phase === 'running' ? S.run('wait:500', 'switch:eye=1', 'wait:500') : null;
    ok(after?.rec.ok && S.play.device === 'evf', `the eye once the page has ended (${short(after?.rec)}, ${S.s.player.session?.device})`);
  } finally { S.s.close(); }
  return r;
}
export async function switchOff() {
  const { MODEL, ok, r } = await tester(), LEAVE = ['SET:MODE_BLE_ALWAYS_OPERATE=1', ...SETUP, 'wait:2000', 'menu', 'wait:500', 'menu', 'wait:9000'];
  const again = (log) => log.filter((t) => /^A53 from: port 28, 56 bytes: 0c 00 00 00/.test(t)).length;
  const S = await open(`${MODEL}-switch`);
  try {
    const x = S.run(...LEAVE, 'menu', 'wait:2000'), switched = S.w.switch_permits, off = S.run('power:off');
    ok(x.rec.ok && switched === 0 && off.rec.ok && S.s.player.phase === 'off', `without a peer the mode is not switched, and the lever's off ends (${short(x.rec)}; permits ${switched}; ${short(off.rec)}, ${S.s.player.phase})`);
  } finally { S.s.close(); }
  const C = await open(`${MODEL}-switch-control`, { mutant: 'switch-permit' });
  try {
    const x = C.run(...LEAVE), n = again(x.wifi), switched = C.w.switch_permits, off = C.run('power:off'), said = String(off.rec.error);
    ok(x.rec.ok && switched === 1 && (MODEL === 'E147' ? n > 4 && !off.rec.ok && /called shutDown 0 .* and the 200\d\d ms of lab time after it/.test(said) : n === 1 && off.rec.ok && C.s.player.phase === 'off'),
      `control: with the permit ${MODEL === 'E147' ? 'command 12 repeats and the off stops at its limit' : 'command 12 fails once and the off ends'} (${short(x.rec)}; ${n} times; permits ${switched}; ${short(off.rec)})`);
  } finally { C.s.close(); }
  return r;
}
export async function silentA53() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-silent`, { a53: 'a53-silent' });
  try {
    const x = S.run(...PAIR, 'wait:8000'), up = S.w.a53(), y = S.run('wait:4000'), said = String(y.rec.error);
    ok(x.rec.ok && JSON.stringify(up) === '[0,0]' && !y.rec.ok && /asked for a reset of the camera/.test(said) && /ARM Start de TimeOut/.test(said), `control: without the start-complete the 10 s timer asks for the restart (${short(x.rec)}; ${JSON.stringify(up)}; ${said.slice(0, 300)})`);
  } finally { S.s.close(); }
  return r;
}
// isc_olnet's requests in a session's log: 1 CONFIG, 2 OPEN, 0x65 GET_MAC, 3 START; 5 STOP, 4 CLOSE; the heartbeat has none
const olnet = (log) => log.map((t) => /^A53 Wi-Fi: (\w+) = (-?\d+)/.exec(t)).filter(Boolean).map((m) => `${m[1]} ${m[2]}`).join(', ');
const AP_UP = 'CONFIG 0, OPEN 0, GET_MAC 0, START 0, GET_MAC 0', AP_DOWN = 'STOP 0, CLOSE 0';

// The text of a QR code (ISO/IEC 18004) of version 4 and level L in byte mode, the one the page draws, in the part of a
// picture given; null where there is none. dark(x, y) reads the picture; the error correction words are not checked.
export function qrText(dark, [x0, y0, x1, y1]) {
  const N = 33, WORDS = 80;
  let l = x1, r = -1, t = y1, b = -1;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (dark(x, y)) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
  const u = (r - l) / N, at = (row, col) => (dark(Math.floor(l + (col + 0.5) * u), Math.floor(t + (row + 0.5) * u)) ? 1 : 0);
  if (!(u >= 2) || Math.abs((b - t) / N - u) > 0.1) return null;
  // the three finder patterns: a 7 x 7 ring round a 3 x 3 square
  for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const d = Math.max(Math.abs(i - 3), Math.abs(j - 3));
    if (at(r0 + i, c0 + j) !== (d === 2 ? 0 : 1)) return null;
  }
  const format = [0, 1, 2, 3, 4, 5, 7, 8].reduce((v, c) => v << 1 | at(8, c), 0), info = (format << 7 ^ 0x5412) >> 10;
  if (info >> 3 !== 1) return null;                    // level L
  const MASKS = [(i, j) => (i + j) % 2, (i) => i % 2, (i, j) => j % 3, (i, j) => (i + j) % 3, (i, j) => ((i >> 1) + Math.floor(j / 3)) % 2,
    (i, j) => (i * j) % 2 + (i * j) % 3, (i, j) => ((i * j) % 2 + (i * j) % 3) % 2, (i, j) => ((i + j) % 2 + (i * j) % 3) % 2], mask = MASKS[info & 7];
  const fixed = (i, j) => (i < 9 && (j < 9 || j >= N - 8)) || (i >= N - 8 && j < 9) || i === 6 || j === 6 || (Math.abs(i - 26) <= 2 && Math.abs(j - 26) <= 2);
  const bits = [];
  for (let j = N - 1, up = true; j > 0; j -= 2, up = !up) {
    if (j === 6) j--;
    for (let k = 0; k < N; k++) for (const c of [j, j - 1]) { const i = up ? N - 1 - k : k; if (!fixed(i, c)) bits.push(at(i, c) ^ (mask(i, c) === 0 ? 1 : 0)); }
  }
  const num = (o, n) => bits.slice(o, o + n).reduce((v, x) => v << 1 | x, 0), n = num(4, 8);
  if (num(0, 4) !== 4 || n > WORDS - 2) return null;   // byte mode
  return String.fromCharCode(...Array.from({ length: n }, (_, k) => num(12 + 8 * k, 8)));
}
// the page's code: "OIS3,3,2," and the network's name and password, the Bluetooth name and passcode, each character
// changed for the one as far from the other end of this list (X)
const OIS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$%*+-/', plain = (t) => [...t].map((c) => OIS[OIS.length - 1 - OIS.indexOf(c)]).join('');
export async function setupNative() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-setup`), { words_to_rgb } = await import('../src/lab/display.mjs');
  const code = () => {
    const c = S.play.lab.compose('tft'), w = c.header.width, h = c.header.height, rgb = words_to_rgb(c.words);
    return qrText((x, y) => rgb[3 * (y * w + x)] < 128, [0.65, 0.18, 1, 0.62].map((f, k) => Math.floor(f * (k % 2 ? h : w))));
  };
  const says = (text) => { const f = text?.split(',') ?? []; return { head: f.slice(0, 3).join(), ssid: plain(f[3] ?? ''), pass: plain(f[4] ?? '') }; };
  try {
    const none = code(), x = S.run(...SETUP, 'wait:500'), c = S.w.node.ap?.config, qr = code(), q = says(qr), up = [S.w.a53(), S.w.node.ap?.up];
    ok(x.rec.ok && none === null && olnet(x.wifi) === AP_UP && c?.ssid.length > 8 && c.pass.length >= 8 && q.head === 'OIS3,3,2' && q.ssid === c.ssid && q.pass === c.pass && JSON.stringify(up) === '[[1,1],true]',
      `Device Connection's QR code has the network and the password the A53 was given (${short(x.rec)}; ${JSON.stringify([none, qr, c, up])}; ${olnet(x.wifi)})`);
    // the -102 of the Bluetooth start changes nothing here, and WIFI_MNGR_REBOOT's heartbeat, every 10 s, is content
    const stay = S.run('wait:12000'), beats = S.w.node.ap?.beats;
    ok(stay.rec.ok && stay.rec.frame === x.rec.frame && beats >= 1, `the page stays (${short(stay.rec)}; frames ${x.rec.frame} ${stay.rec.frame}; heartbeats ${beats})`);
    const y = S.run('menu', 'wait:2000'), down = [S.w.a53(), S.w.node.ap, S.w.node.stops];
    ok(y.rec.ok && olnet(y.wifi) === AP_DOWN && JSON.stringify(down) === '[[0,0],null,1]' && code() === null, `MENU ends it (${short(y.rec)}; ${olnet(y.wifi)}; ${JSON.stringify(down)})`);
    const again = S.run('menu', 'ok', 'ok', 'ok', 'ok', 'wait:500'), q2 = says(code());
    ok(again.rec.ok && olnet(again.wifi) === AP_UP && q2.ssid === c?.ssid && S.w.node.starts === 2 && S.play.cpu1.problem() === null, `a second visit shows it again (${short(again.rec)}; ${JSON.stringify(q2)}; ${olnet(again.wifi)}; starts ${S.w.node.starts})`);
    ok(S.s.summary().stand_ins.includes('S-A53AP'), 'the session names S-A53AP');
    const off = S.run('power:off');
    ok(off.rec.ok && S.s.player.session === null && S.w.node.stops === 2, `the lever's off from the page: off after the A53's stop (${short(off.rec)}; stops ${S.w.node.stops})`);
  } finally { S.s.close(); }
  return r;
}
export async function setupControl() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-setup-nowlan`, { a53: 'no-wlan' });
  try {
    const x = S.run(...SETUP, 'wait:8000'), down = [S.w.a53(), S.w.node.stops];
    ok(x.rec.ok && olnet(x.wifi) === 'CONFIG 0, OPEN 19, CLOSE 0' && JSON.stringify(down) === '[[0,0],1]', `control: with no wlan0 the page ends as with S-WIFIMNGR and the A53 stops (${short(x.rec)}; ${olnet(x.wifi)}; ${JSON.stringify(down)})`);
    const menu = S.run('menu', 'wait:500');
    ok(menu.rec.ok && menu.rec.gui === MENU, `control: MENU opens the menu then (${short(menu.rec)})`);
  } finally { S.s.close(); }
  return r;
}
export async function permitControl() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-permit`, { mutant: 'no-wifipermit' });
  try {
    const x = S.run(...PAIR, 'wait:7000');
    // (the A53 starts and answers on ports 27 and 26 as in pairNative; the Bluetooth start, port 28, is all that is missing)
    ok(x.rec.ok && /^H-WIFISTART: /.test(x.wifi[0]) && is(x.wifi.slice(1), START.slice(0, 3)) && S.w.node.starts === 1, `control: without A-WIFIPERMIT the A53 starts and no Bluetooth start reaches blebridge (${short(x.rec)}; starts ${S.w.node.starts}; ${JSON.stringify(x.wifi)})`);
  } finally { S.s.close(); }
  return r;
}
// under control camapp 1 S-TRAACK answers connectBle, so no manager would be asked: the option is refused at the start
export async function nativeRefused() {
  const { MODEL, ok, r } = await tester(), { openSession } = await import('../host/session.mjs');
  const s = await openSession({ settle: 450, nvram: 'off', wifi: 'native', camapp: 1, out: path.join(J, 'out/test-wifimgr', `${MODEL}-camapp1-${process.pid}`), say: () => {} });
  ok(/--wifi native: under control camapp 1 and 2 S-TRAACK/.test(s.failed?.message ?? ''), `refused under control camapp 1: ${String(s.failed?.message).slice(0, 300)}`);
  s.close();
  return r;
}
export async function wifiManagerNative() {
  const out = { checks: 0, bad: [] };
  for (const f of [wifimgrUnits, pairNative, offNative, eyeNative, switchOff, silentA53, setupNative, setupControl, permitControl, nativeRefused]) { const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await wifiManagerNative();
  console.log(`the wireless manager on CPU 1: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
