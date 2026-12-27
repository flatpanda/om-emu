// The wireless manager natively on CPU 1 (--wifi native: src/lab/wifimgr.mjs, src/lab/a53node.mjs, src/dev/ca53.mjs;
// docs/hle-gaps/4.10.md 4.10.15), sessions with no kept state on the process's model (bin/test.mjs: E143 here, E146 and
// E147 in children):
//   wifimgrUnits  (firmware-free) the A53's power words: the domain on and off in the driver's order, the A53 out of
//                 reset with the last write alone, a release with the domain off and a request out of order refused;
//                 the doorbells: bank 1's bits raise core 1's request alone and the acknowledge drops them, the A53's words
//                 of every bank and the second of bank 0 alone; a FIFO's messages over its end, and a full one
//   pairNative    Start Pairing: the manager sets its ready byte itself, SYS_CA53_start ends after the start-complete
//                 and SYS_CA53_stop after the stop doorbell; blebridge's -102 after 5 s ends the page as the stand-in's
//                 does (the same frames), MENU opens the menu, and a second pairing starts and stops the A53 again
//   offNative     the power lever's off in the 5 s: the A53 stops, then the camera's off ends
//   silentA53     control: without the start-complete the start's 10 s timer asks for the camera's restart, by its name
//   setupNative   Device Connection's setup gets past the Bluetooth start and stops by name at isc_olnet's request
//   permitControl control: without A-WIFIPERMIT no Bluetooth start reaches the A53's daemon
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
  return r;
}

async function open(name, { wifi = 'native', mutant = null, a53 = null } = {}) {
  const { openSession } = await import('../host/session.mjs');
  const s = await openSession({ settle: 450, nvram: 'off', wifi, out: path.join(J, 'out/test-wifimgr', `${name}-${process.pid}`), say: () => {} });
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
// blebridge's -102, on E147 the advertising it starts 1 s after it and its failure too, then the stop
const END = (model) => [/^A53 to: node 1 port 28, 56 bytes: 01 00 00 00 9a ff ff ff 01 /, ...(model === 'E147' ? [/^A53 from: port 28, 56 bytes: 0c 00 00 00 01 /, /^A53 to: node 1 port 28, 56 bytes: 0c 00 00 00 ff ff ff ff 01 /] : []),
  /^A53 stop: the stop doorbell$/];
const is = (log, want) => log.length === want.length && want.every((re, k) => re.test(log[k]));

export async function pairNative() {
  const { MODEL, ok, r } = await tester();
  const T = await open(`${MODEL}-pair-standin`, { wifi: 'stand-in' });
  let y, e2, other;
  try { y = T.run(...PAIR); e2 = T.run('wait:7000'); other = T.s.summary().stand_ins; } finally { T.s.close(); }
  const S = await open(`${MODEL}-pair`);
  try {
    const idle = S.w.ready();
    const x = S.run(...PAIR), up = [S.w.a53(), S.w.node.power.run];
    ok(x.rec.ok && idle === 0 && /^H-WIFISTART: .* its ready byte set by itself$/.test(x.wifi[0]) && is(x.wifi.slice(1), START) && x.texts.some((t) => t?.startsWith('Pairing in progress.')) && x.rec.frame === y.rec.frame,
      `Start Pairing starts the manager and the A53, on the stand-in's page (${short(x.rec)}; frames ${x.rec.frame} ${y.rec.frame}; ready ${idle}; ${JSON.stringify(x.wifi)})`);
    ok(JSON.stringify(up) === '[[1,1],true]', `SYS_CA53_start ended, the A53 up: ${JSON.stringify(up)}`);
    const end = S.run('wait:7000'), down = [S.w.a53(), S.w.node.power.run];
    ok(end.rec.ok && is(end.wifi, END(MODEL)) && JSON.stringify(down) === '[[0,0],false]' && end.rec.gui === e2.rec.gui && end.rec.frame !== x.rec.frame, `the failed start ends the page, SYS_CA53_stop ended (${short(end.rec)}; ${JSON.stringify(down)}; ${JSON.stringify(end.wifi)}; the stand-in's ${short(e2.rec)})`);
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
export async function silentA53() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-silent`, { a53: 'a53-silent' });
  try {
    const x = S.run(...PAIR, 'wait:8000'), up = S.w.a53(), y = S.run('wait:4000'), said = String(y.rec.error);
    ok(x.rec.ok && JSON.stringify(up) === '[0,0]' && !y.rec.ok && /asked for a reset of the camera/.test(said) && /ARM Start de TimeOut/.test(said), `control: without the start-complete the 10 s timer asks for the restart (${short(x.rec)}; ${JSON.stringify(up)}; ${said.slice(0, 300)})`);
  } finally { S.s.close(); }
  return r;
}
export async function setupNative() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-setup`);
  try {
    const x = S.run(...SETUP, 'wait:3000');
    ok(!x.rec.ok && /S-A53ISC: a request to isc_olnet \(port 20\)/.test(x.rec.error) && S.w.node.starts === 1, `Device Connection stops by name at isc_olnet's request (${short(x.rec)})`);
  } finally { S.s.close(); }
  return r;
}
export async function permitControl() {
  const { MODEL, ok, r } = await tester(), S = await open(`${MODEL}-permit`, { mutant: 'no-wifipermit' });
  try {
    const x = S.run(...PAIR, 'wait:7000');
    ok(S.w.permits === 0 && !x.wifi.some((t) => /^A53 from: port 28/.test(t)), `control: without A-WIFIPERMIT no Bluetooth start reaches blebridge (${short(x.rec)}; ${JSON.stringify(x.wifi)})`);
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
  for (const f of [wifimgrUnits, pairNative, offNative, silentA53, setupNative, permitControl, nativeRefused]) { const r = await f(); out.checks += r.checks; out.bad.push(...r.bad); }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await wifiManagerNative();
  console.log(`the wireless manager on CPU 1: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
