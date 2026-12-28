// The MN's sleep and wake of the sub-CPU (MN pin 100 to PA0, the power manager's 0x85 {4} and {5}, H-SCPUPOLL at its two
// polls of pin 102; docs/hle-gaps/4.7.md 4.7.62) on the body of OM_EMU_MODEL, E143, E146 or E147:
//   scpuSleepWire     (the SCPU image) a scripted MN on the link, the sub-CPU's own firmware against S-SCPUDEV: the lines'
//                     changes and the frames of the sleep, the wake by PA0, the wakes by a PC13 and a PC5 edge, the
//                     edges that do not wake, and the control, PA0 left high: the sub-CPU wakes by itself
//   scpuSleepSession  (firmware) the MN's own function (E143 0x5005cf4e) in a play session with either sub-CPU: the
//                     sleep, the wake, the sleep with a USB cable's PC13 edge, the wake after it, and the control, pin
//                     100's fall kept from the sub-CPU; the same frames, line changes and answer bytes with both
//   node emu/test/test_scpusleep.mjs [wire|session]
import { createHash } from 'node:crypto';
import { ScpuDev, ScpuMemory } from '../src/lab/scpudev.mjs';
import { ScpuM4, LINK_HZ } from '../src/lab/scpum4.mjs';
import { bytesHex } from '../src/util/bytes.mjs';
import { MODEL } from '../src/fw/model.mjs';
import { notRun, partNamed } from './testrun.mjs';

const J = JSON.stringify;
// the system-control task's state byte in the images whose code was read (E143's and E146's are the same image; E147's
// address was not looked for), and S-SCPUDEV's names of its values
const STATE_AT = new Map([['2d930ac588014c250391d6af3a49fe7372852fc5eafbac5d2ac73df04be94807', 0x2000bded]]);
const STATES = ['steady', 'steady_wait', 'bkground', 'pwr_save', 'hibernation', 'standby'];

// a scripted MN: PER_SCPU's handshake on either sub-CPU, with the changes of its two lines recorded; pass: lets time go by
function scriptedMn(dev, pass) {
  const st = { ready: null }, lines = [];
  const line = (n) => (v) => { if (n === 'ready') st.ready = v; lines.push(`${n} ${v}`); };
  dev.connect({ ready: line('ready'), message: line('message') }, { request: 1, reset: 0, wake: 1 });
  st.ready = dev.out.ready;
  const drain = () => { while (dev.step()); };
  const until = (want) => { for (let n = 0; st.ready !== want; n++) if (!dev.step() && n > 100) throw new Error(`the sub-CPU's ready line stays ${st.ready} after ${lines.join(', ')}`); };
  const turn = () => { pass(20e6); drain(); }, settle = () => { drain(); for (let k = 0; k < 10; k++) turn(); };
  const take = () => lines.splice(0).join(', ');
  const mn = {
    settle, take, dev,
    // the MN's poll once a message waits, for at most a second: the port scan's report. (Without the poll the sub-CPU's
    // firmware gives the message up within 1.2 s and stops its link, X)
    poll: () => { for (let k = 0; k < 50 && dev.out.message; k++) turn(); return dev.out.message ? 'no message' : mn.send(0x8F, []); },
    pin: (n, v) => { dev.pin(n, v); settle(); return take(); },
    port: (n, v) => { dev.port(n, v); settle(); return take(); },
    send(cmd, data) {
      const f = new Uint8Array(10); f[0] = data.length + 2; f[1] = cmd; f.set(data, 2);
      until(1); dev.pin('request', 0); until(0); dev.exchange(f, LINK_HZ); until(1);
      let r = null;
      if (cmd & 0x80) { until(0); const l = dev.exchange(new Uint8Array(1), LINK_HZ); r = bytesHex(l) + bytesHex(dev.exchange(new Uint8Array(l[0] - 1), LINK_HZ)); until(1); }
      dev.pin('request', 1); settle();
      return `${bytesHex(f.subarray(0, f[0]))} -> ${r}: ${take()}`;
    },
  };
  return mn;
}
export async function scpuSleepWire() {
  const bad = [], skipped = [];
  let checks = 0;
  const { loadScpuImage } = await import('../checks/lib/env.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  let image = null;
  try { image = loadScpuImage(); } catch (e) { if (!/no SCPU block/.test(e.message)) throw e; skipped.push(e.message); }
  if (!image) { if (!skipped.length) skipped.push('no SCPU image'); return { checks, bad, skipped }; }
  const lle = MODEL_INFO.scpu_lle, at = STATE_AT.get(lle.sha256);
  const run = (native) => {
    const t = { ns: 0 };
    const dev = native ? new ScpuM4(image, { now: () => t.ns, lle, board: { drive: { PC13: 1, PC5: 0 } } })
      : new ScpuDev(new ScpuMemory(() => 1000), { words: [], quiet: [], image: lle.sha256 });
    if (!native) dev.port('PC13', 1);
    const mn = scriptedMn(dev, (ns) => { t.ns += ns; }), rows = {};
    const state = () => (native ? (at === undefined ? '' : STATES[dev.m.sram[at - 0x20000000]]) : at === undefined ? '' : dev.power);
    const row = (name, what) => { rows[name] = `${what}; ${state()}`; };
    const sleep = () => { const a = mn.pin('wake', 0); return `${a}|${mn.send(0x85, [4, 0, 0])}`; };
    const wake = () => { const a = mn.pin('wake', 1); return `${a}|${mn.send(0x85, [5, 0, 0])}`; };
    const steps = () => {
    mn.settle(); mn.take();
    row('start', mn.send(0x85, [2, 0, 0]));
    row('the port scan', mn.send(0x88, []));
    row('sleep', sleep());
    row('PA0 high', mn.pin('wake', 1));
    row('wake', mn.send(0x85, [5, 0, 0]));
    sleep();
    row('PC5 high asleep', mn.port('PC5', 1));
    row('PC5 low asleep', mn.port('PC5', 0));
    row('the wake after PC5', wake());
    mn.port('PC5', 1);
    row('the sleep with PC5 high', sleep());
    row('PC5 falls asleep', mn.port('PC5', 0));
    row('the wake after its fall', wake());
    sleep();
    row('PC13 low asleep', mn.port('PC13', 0));
    row('the wake after PC13', wake());
    row('the poll after PC13', mn.poll());
    row('the sleep with PC13 low', sleep());
    row('the wake with PC13 low', wake());
    row('PC13 high awake', mn.port('PC13', 1));
    row('its poll', mn.poll());
    row('control: PA0 left high', mn.send(0x85, [4, 0, 0]));
    };
    try { steps(); } catch (e) { row('stopped', `${e.message}; ${native ? dev.consoleText().slice(-1500) : dev.log.slice(-8).join(' / ')}`); }
    return rows;
  };
  const dev = run(false), m4 = run(true);
  if (process.env.OM_SHOW) console.log(J({ dev, m4 }, null, 1));
  for (const k of Object.keys(m4)) ok(dev[k] === m4[k], `${k}: the sub-CPU's firmware ${m4[k]}, S-SCPUDEV ${dev[k]}`);
  ok(/ready 0; (hibernation)?$/.test(m4.sleep), `the sleep ends with the link stopped: ${m4.sleep}`);
  ok(m4['PA0 high'].startsWith('ready 1;'), `PA0's rise: PC3 high alone, no message line: ${m4['PA0 high']}`);
  ok(/message 0, message 1/.test(m4['PC13 low asleep']) && /ready 1/.test(m4['PC13 low asleep']), `PC13's fall: PC3 high and a pulse of PC2: ${m4['PC13 low asleep']}`);
  ok(/ready 0, ready 1;/.test(m4['control: PA0 left high']), `control, PA0 left high: the link up again by itself: ${m4['control: PA0 left high']}`);
  return { checks, bad, skipped };
}

export async function scpuSleepSession() {
  const bad = [], skipped = [];
  let checks = 0;
  const { loadImage, loadBlock, loadNand, loadScpuImage } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const { scpuSleepOf } = await import('../src/lab/power.mjs');
  const { EXPECTED_ERRLOG } = await import('../src/lab/display.mjs');
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  let scpuImage = null;
  try { scpuImage = loadScpuImage(); } catch (e) { if (!/no SCPU block/.test(e.message)) throw e; skipped.push(e.message); }
  if (!scpuImage) { if (!skipped.length) skipped.push('no SCPU image'); return { checks, bad, skipped }; }
  const base = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const f = scpuSleepOf(base.rom, BOARD.scpu_link.ready.pin);
  const run = (native) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
      { ...base, ...(native ? { scpu: 'native', scpuImage, ScpuM4 } : { scpu: 'off' }) });
    pl.usb_start = 'out';
    pl.open_session();
    const { session } = pl, lab = session.lab, dev = lab.scpu_dev, pins = lab.sim.m.devices.linkpins, scpu = lab.sim.m.devices.scpu, lines = [], rows = {};
    const at = STATE_AT.get(MODEL_INFO.scpu_lle.sha256), state = () => (at === undefined ? '' : native ? STATES[dev.m.sram[at - 0x20000000]] : dev.power);
    const setReady = pins.setReady.bind(pins), setMessage = scpu.setMessage.bind(scpu);
    pins.setReady = (v) => { lines.push(`ready ${v}`); return setReady(v); };
    scpu.setMessage = (v) => { lines.push(`message ${v}`); return setMessage(v); };
    const pass = (ms) => { const t0 = lab.lab_time(); for (let k = 1; k <= ms / 50; k++) session.idle_slice(t0 + k * 50e6); };
    // (settled false: the state byte is not compared, the sub-CPU's task writes it a little after the frame)
    const row = (name, act, settled = true) => {
      const f0 = dev.frames.length, e0 = lab.kernel.errors.length;
      lines.length = 0;
      act();
      const errlog = lab.kernel.errors.slice(e0).filter(([c]) => !EXPECTED_ERRLOG.has(c)).map(([c]) => '0x' + c.toString(16));
      rows[name] = { frames: dev.frames.slice(f0).map((x) => `${x.cmd} ${x.data} -> ${x.reply}`), lines: lines.join(', '), ready: pins.level.ready, ...(settled && { state: state() }), errlog };
    };
    const call = (d0) => lab.step(`the sub-CPU's ${d0 ? 'wake' : 'sleep'}`, () => lab.call(f.fn, { d0 }, null, [0xF0, 68], 60000000));
    try {
      pass(1000);
      row('sleep', () => call(0), false);
      row('asleep', () => { for (let k = 0; k < 64 && dev.step(); k++); });
      row('wake', () => call(1), false);
      row('awake', () => pass(1000));
      const pin = dev.pin.bind(dev);
      dev.pin = (n, v) => (n === 'wake' ? undefined : pin(n, v));
      row('control: PA0 left high', () => { call(0); for (let k = 0; k < 64 && dev.step(); k++); });
      dev.pin = pin;
      call(1);
      call(0);
      row('cable', () => { dev.port('PC13', 0); for (let k = 0; k < 64 && dev.step(); k++); });
      rows.cable.pending = scpu.pending & 8;
      row('wake after the cable', () => call(1), false);
      ok(pl.stand_ins_in_use().includes('H-SCPUPOLL'), 'the stand-ins name H-SCPUPOLL');
    } finally { pl.close_session(); }
    return rows;
  };
  const dev = run(false), m4 = run(true);
  if (process.env.OM_SHOW) console.log(J({ fn: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, '0x' + v.toString(16)])), dev, m4 }, null, 1));
  for (const k of Object.keys(m4)) ok(J(dev[k]) === J(m4[k]), `${k}: with the sub-CPU's firmware ${J(m4[k])}, with S-SCPUDEV ${J(dev[k])}`);
  const s = (n, z) => m4[n].state === '' || m4[n].state === z;
  ok(m4.sleep.frames.length === 1 && m4.sleep.frames[0] === '0x85 040000 -> 0585048501' && m4.asleep.ready === 0 && s('asleep', 'hibernation'), `the sleep: ${J(m4.sleep)}, ${J(m4.asleep)}`);
  ok(m4.wake.frames[0] === '0x85 050000 -> 0585058501' && m4.awake.ready === 1 && s('awake', 'steady') && !/message/.test(m4.wake.lines), `the wake: ${J(m4.wake)}, ${J(m4.awake)}`);
  ok(/message 0, message 1/.test(m4.cable.lines) && m4.cable.pending === 8 && m4.cable.ready === 1 && s('cable', 'steady_wait'), `the cable: ${J(m4.cable)}`);
  ok(m4['control: PA0 left high'].ready === 1 && s('control: PA0 left high', 'steady_wait'), `control: ${J(m4['control: PA0 left high'])}`);
  return { checks, bad, skipped };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const only = process.argv[2];
  partNamed(only, ['wire', 'session']);
  let n = 0;
  for (const [name, fn, title] of [['wire', scpuSleepWire, 'the sub-CPU\'s sleep and wake on the link'], ['session', scpuSleepSession, 'the MN\'s sleep and wake of the sub-CPU']]) {
    if (only && only !== name) continue;
    const { checks, bad, skipped } = await fn();
    bad.forEach((x) => console.log('  ', x));
    console.log(`${title}: ${checks - bad.length}/${checks}`);
    skipped.forEach((x) => notRun(`${title} on ${MODEL}`, x));
    n += bad.length;
  }
  process.exit(n ? 1 : 0);
}
