// The eye sensor's driver from its pin (src/lab/eye.mjs H-EYESTART, H-EYEPIN, S-EYECHIP; docs/hle-gaps/4.7.md 4.7.70):
//   eyeUnits     (firmware-free, in test-pure.mjs) the rule src/fw/facts-eye.mjs eyeDriver on an image built here: the
//                pin set-up, its one caller, the id word and the pin; none gives null, two set-ups, two callers or none
//                throw. S-EYECHIP: a write of several bytes the next registers, a read so; a register read before it is
//                written, one outside 0x80..0x91, another address and a read with no register before it are refused
//   eyeSession   (the process's model) E143, E146: at the start the driver's task waits, the eye word is 1 (away) and
//                the chip configured; the eye input's two changes and an LV one go through the pin: the callback, the
//                eye word, one EV_EYESENSOR_STATUS each with the state, the eye-state setter not called, and the
//                application changes its output; the driver's 1 s check writes the chip again after its enable register
//                is cleared here. An EVF start has the state 2 from the start. Control: the mutant no-eyedriver has no
//                driver, the state 0 at the start and the setter called
//   pollUnits    (firmware-free, in test-pure.mjs) the chip of the polling bodies, S-EYEPROX (4.7.72): its interrupt at
//                the two thresholds, held until its reset, the count, and what it refuses
//   pollSession  E147, E144 and the seven others of POLL_BODIES: the rule eyePoll's pin and channel; at the start the
//                state 1 and the chip's thresholds armed; the eye input's two changes and an LV one through the poll:
//                the pin low, the chip read, the eye word, one EV_EYESENSOR_STATUS each, no setter, the output changed;
//                an EVF start. Controls: no-eyedriver (the setter, or the lab's word where none is placed), and the pin
//                held high while the count goes down and, from there, while it goes up: the driver sees the eye neither
//                leave nor arrive until the pin is let go
//   node emu/test/test_eyedrv.mjs [--units]          (OM_EMU_MODEL=E146)
// pin and PER_SIO channel of each polling body
export const POLL_BODIES = { E147: [112, 7], E144: [208, 5], E148: [208, 5], E137: [208, 5], E140: [2, 5], E139: [110, 10], E134: [72, 10], E130: [81, 5], E125: [63, 5] };
const EYE_SET = 0x50050EFD, EYE_WORD = 0xA32C1F44, EYE_EVENT = 0x02022301;
const EVF = 2, TFT = 1, ENABLE = 0x80, ENABLED = 0xa0;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const throws = (f, re) => { try { f(); return false; } catch (e) { return re.test(e.message); } };

export async function eyeUnits() {
  const t = tester(), { ok } = t;
  const { eyeDriver } = await import('../src/fw/facts-eye.mjs');
  const { EyeChip } = await import('../src/lab/eye.mjs');
  // an image with the two functions: init(at) calls something, then the pin set-up `to`; setup(at, pin, again)
  const build = (parts) => {
    const img = new Uint8Array(0x1000);
    for (const [at, bytes] of parts) img.set(bytes, at);
    return img;
  };
  const rel16 = (from, to) => [0xcd, (to - from) & 0xff, (to - from) >> 8 & 0xff];
  const init = (at, to) => [at, [...rel16(at, 0x20), 0xb0, 0x10, ...rel16(at + 5, to), 0x00, 0x04, 0xfc, 0xac, 0x34, 0x12, 0x04, 0x60, 0x18, 0xdd, 0, 1, 0, 0, 0xc0, 0x18]];
  const setup = (at, pin, again = pin) => [at, [0xfc, 0xdc, 1, 2, 3, 4, 0x00, 0x85, 0x18, 0xdd, 0, 1, 0, 0, 0xa0, 0x08, 0x80, pin, 0x85, 0x05, ...rel16(0, 0x100), 0x80, 0x08, ...rel16(0, 0x80), 0x00, 0x04,
    0x80, again, ...rel16(0, 0x90), 0x00, 0x04, 0xdf, 0x00, 0x04]];
  const one = eyeDriver(build([init(0x100, 0x400), setup(0x400, 77)]));
  ok(one && one.init === 0x50000100 && one.id === 0x60041234 && one.pin === 77, `the rule on one driver: ${JSON.stringify(one)}`);
  ok(eyeDriver(build([])) === null && eyeDriver(build([init(0x100, 0x400), setup(0x400, 77, 78)])) === null, 'no pin set-up, or one whose two pins differ: null');
  ok(throws(() => eyeDriver(build([init(0x100, 0x400), setup(0x400, 77), setup(0x500, 77)])), /2 pin set-ups/), 'two pin set-ups throw');
  ok(throws(() => eyeDriver(build([setup(0x400, 77)])), /0 module inits/) && throws(() => eyeDriver(build([init(0x100, 0x400), init(0x200, 0x400), setup(0x400, 77)])), /2 module inits/), 'no caller, or two, throw');
  const c = new EyeChip(), w = (...b) => c.write(0x39, Uint8Array.from(b));
  w(0x88, 1, 2, 3); w(0x89);
  ok(c.read(0x39, 2).join() === '2,3', 'the chip: a write of three bytes, a read of two from the second register');
  ok(throws(() => c.read(0x39, 1), /no register/), 'the chip: a read with no register written before it');
  w(0x90);
  ok(throws(() => c.read(0x39, 2), /0x90 read before/), 'the chip: its data registers are not modelled');
  ok(throws(() => w(0x7f, 1), /0x7f/) && throws(() => w(0x91, 1, 2), /0x92/) && throws(() => c.write(0x38, Uint8Array.of(0x80)), /address/), 'the chip: a register outside its range, another address');
  return t;
}

export async function pollUnits() {
  const t = tester(), { ok } = t;
  const { ProxChip } = await import('../src/lab/eye.mjs');
  const { eyePoll } = await import('../src/fw/facts-eye.mjs');
  // the poll alone at `at`: `cmp 1,d0; bne; mov 77,d0; call; cmp 0,d0; bne; mov 4,d0; call`
  const image = (...ats) => {
    const img = new Uint8Array(0x1000);
    for (const at of ats) img.set([0xa0, 1, 0xc9, 16, 0x80, 77, 0xcd, 0, 1, 0, 4, 0xa0, 0, 0xc9, 7, 0x80, 4, 0xcd, 0, 2, 0, 4], at);
    return img;
  };
  ok(eyePoll(image()) === null, 'the rule: no poll of a pin gives null');
  ok(throws(() => eyePoll(image(0x400, 0x600)), /2 polls of a pin/) && throws(() => eyePoll(image(0x400)), /no wait of a period/), 'the rule: two polls, or one with no period, throw');
  const line = [], c = new ProxChip((v) => line.push(v)), w = (...b) => c.write(0x38, Uint8Array.from(b)), level = () => line.at(-1);
  w(0x4a, 0x21); w(0x4b, 91); w(0x4c, 0); w(0x4d, 0); w(0x4e, 0);
  c.set_near(true);
  ok(level() === 1, 'the chip: no measurement before its mode register has the proximity bit');
  c.set_near(false); w(0x41, 0x42);
  ok(level() === 1, 'the chip: a count of 0 is inside {91, 0}');
  c.set_near(true); w(0x44);
  ok(level() === 0 && c.read(0x38, 2).join() === '255,15', 'the chip: the count above the high threshold: the output low, the count 0xfff');
  w(0x4b, 0xff); w(0x4c, 0x0f); w(0x4d, 74);
  ok(level() === 0, 'the chip: the interrupt is held with new thresholds');
  w(0x40, 0x4a);
  ok(level() === 1, 'the chip: its reset lets the output go, the count inside {0xfff, 74}');
  c.set_near(false);
  ok(level() === 0, 'the chip: the count under the low threshold: low');
  w(0x40, 0x4a);
  ok(level() === 0, 'the chip: a reset with the count still outside: low again');
  w(0x40, 0xca);
  ok(level() === 1, 'the chip: a software reset');
  w(0x42);
  ok(throws(() => c.read(0x38, 1), /0x42 read before/) && throws(() => c.read(0x38, 1), /no register/), 'the chip: a register not written, a read with no register');
  ok(throws(() => w(0x55, 1), /0x55/) && throws(() => w(0x44, 1), /measurement/) && throws(() => c.write(0x39, Uint8Array.of(0x40)), /address/), 'the chip: a register outside its range, the count written, another address');
  w(0x41, 0x42);
  ok(throws(() => w(0x4a, 0x01), /interrupt register 0x1/), 'the chip: another interrupt mode');
  return t;
}

async function run({ mutant = null, device = null, more = null } = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A, isUnmapped } = await import('../src/fw/model.mjs'), placed = (a) => !isUnmapped(A(a));
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }), ...(device && { device }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, word = () => lab.sim.read(A(EYE_WORD), 1)[0], events = [], setter = [];
  lab.observe(A(PUBLISH), (l, r) => { if (r.d0 >>> 0 === EYE_EVENT) events.push(r.d1 & 0xFF); }, 'test: the eye event');
  if (placed(EYE_SET)) lab.observe(A(EYE_SET), (l, r) => setter.push(r.d0 & 0xFF), 'test: the eye-state setter');
  const r = { device: s.device, state: word(), eye: s.eye_sensor?.status() ?? null, waiting: s.eye_sensor ? lab.nk.state(s.eye_sensor.tid) : null, steps: [] };
  pl.run_input({ type: 'token', token: 'WAIT:2000' });
  for (const id of ['eye', 'eye', 'lv']) {
    const n = events.length;
    let rec = null, err = null;
    try { rec = pl.run_input({ type: 'key', id, action: 'down' }); } catch (e) { err = e.message.slice(0, 500); }
    r.steps.push({ id, err, device: s.device, changed: rec?.switch?.changed ?? null, state: word(), events: events.slice(n) });
    if (err) break;
  }
  if (more) r.more = more(pl, s);
  Object.assign(r, { setter, used: pl.stand_ins_in_use(), after: s.eye_sensor?.status() ?? null });
  pl.close_session();
  return r;
}
const PUBLISH = 0x50025095;
const switched = (r, first) => r.steps.length === 3 && r.steps.every((x, i) => !x.err && x.changed !== false && x.state === [first, 3 - first, first][i] && x.device === (x.state === EVF ? 'evf' : 'tft') && x.events.join() === String(x.state));
const DRIVER = ['H-EYESTART', 'H-EYEPIN', 'S-EYECHIP', 'S-EYEPROX'];

export async function pollSession() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { MODEL, A, isUnmapped } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { eyeDriver, eyePoll } = await import('../src/fw/facts-eye.mjs');
  const f = eyePoll(loadImage()), [pin, channel] = POLL_BODIES[MODEL], setter = !isUnmapped(A(EYE_SET));
  ok(f && f.pin === pin && f.channel === channel && f.state === A(EYE_WORD) && eyeDriver(loadImage()) === null, `${MODEL}: the rule: ${J(f)}`);
  // the control in the first session, which has the eye at the finder by then: the pin held at rest while the count goes
  // down (the eye leaves), let go, and the same while it goes up (the eye arrives)
  const n = await run({ more: (pl, s) => [false, true].map((near) => {
    const e = s.eye_sensor, line = e.chip.line, reads = e.chip.reads, was = e.state(), from = e.chip.count;
    e.chip.line = () => {};
    e.chip.set_near(near);
    s.lab.elapse(200, 'test: the pin held');
    const held = { was, from, to: e.chip.count, state: e.state(), low: e.chip.low, counts: e.chip.reads - reads };
    e.chip.line = line; e.chip.measure();
    s.lab.elapse(200, 'test: the pin let go');
    return { ...held, after: e.state() };
  }) });
  const th = (e) => [e?.chip.high_threshold, e?.chip.low_threshold];
  ok(n.state === TFT && n.eye?.level === 1 && n.eye.chip.count === 0 && th(n.eye)[0] > 0 && th(n.eye)[0] < 0xfff && th(n.eye)[1] === 0, `${MODEL}: the start: ${J([n.state, n.eye])}`);
  ok(switched(n, EVF), `${MODEL}: the eye, the eye and LV: ${J(n.steps)}`);
  ok(n.setter.length === 0 && n.after?.changes.length === 3 && n.after.changes.every(([, ns]) => ns > 0) && n.after.level === 1, `${MODEL}: three changes by the chip, the setter not called: ${J([n.setter, n.after])}`);
  ok(n.used.includes('H-EYESTART') && n.used.includes('S-EYEPROX') && !['H-EYESTATE', 'S-EYEWORD', 'H-EYEPIN', 'S-EYECHIP'].some((l) => n.used.includes(l)), `${MODEL}: in use ${n.used.filter((l) => /EYE/.test(l))}`);
  for (const [i, what, was, then] of [[0, 'leaves', EVF, TFT], [1, 'arrives', TFT, EVF]]) {
    const m = n.more?.[i];
    ok(m && m.was === was && (then === EVF ? m.to > m.from : m.to < m.from) && m.state === was && m.low && m.after === then, `${MODEL}: control, the pin held high while the eye ${what}: the driver keeps its state, and takes the change with the pin let go: ${J(m)}`);
  }
  const e = await run({ device: 'evf' });
  ok(e.device === 'evf' && e.state === EVF && th(e.eye)[0] === 0xfff && th(e.eye)[1] > 0 && switched(e, TFT) && e.setter.length === 0, `${MODEL}: an EVF start: ${J([e.state, e.eye, e.steps])}`);
  const c = await run({ mutant: 'no-eyedriver' });
  ok(c.eye === null && c.state === 0 && c.setter.join() === (setter ? '2,1,2' : '') && switched(c, EVF) && c.used.includes('S-EYEWORD') === !setter && !DRIVER.some((l) => c.used.includes(l)), `${MODEL}: control no-eyedriver: ${J([c.eye, c.state, c.setter, c.steps])}`);
  return t;
}

export async function eyeSession() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { MODEL } = await import('../src/fw/model.mjs');
  const LABELS = DRIVER.slice(0, 3);
  // the driver's check of its chip: its enable register cleared behind its back, 1.5 s
  const n = await run({ more: (pl, s) => {
    const chip = s.eye_sensor.chip, w0 = chip.writes;
    chip.regs.set(ENABLE, 0);
    pl.run_input({ type: 'token', token: 'WAIT:1500' });
    return { enable: chip.regs.get(ENABLE), writes: chip.writes - w0 };
  } });
  ok(switched(n, EVF), `${MODEL}: the eye, the eye and LV: ${J(n.steps)}`);
  ok(n.state === TFT && n.waiting === 0x4 && n.eye.level === 1 && n.eye.chip.regs['0x80'] === ENABLED, `${MODEL}: the start: ${J([n.state, n.waiting, n.eye])}`);
  ok(n.setter.length === 0 && n.after.changes.length === 3 && n.after.changes.every(([, ns]) => ns > 0), `${MODEL}: the pin's three changes, the setter not called: ${J([n.setter, n.after.changes])}`);
  ok(LABELS.every((l) => n.used.includes(l)) && !n.used.includes('H-EYESTATE'), `${MODEL}: in use ${n.used.filter((l) => /EYE/.test(l))}`);
  ok(n.more.enable === ENABLED && n.more.writes > 1, `${MODEL}: the chip configured again by the driver's 1 s check: ${J(n.more)}`);
  const e = await run({ device: 'evf' });
  ok(e.device === 'evf' && e.state === EVF && e.eye.level === 0 && switched(e, TFT) && e.setter.length === 0, `${MODEL}: an EVF start: ${J([e.state, e.eye?.level, e.steps, e.setter])}`);
  const c = await run({ mutant: 'no-eyedriver' });
  ok(c.eye === null && c.state === 0 && c.setter.join() === '2,1,2' && switched(c, EVF) && c.used.includes('H-EYESTATE') && !LABELS.some((l) => c.used.includes(l)), `${MODEL}: control no-eyedriver: ${J([c.eye, c.state, c.setter, c.steps])}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const units = process.argv.includes('--units');
  let bad = 0;
  const polls = (process.env.OM_EMU_MODEL ?? 'E143') in POLL_BODIES;
  for (const [name, f] of [['the eye sensor\'s rule and chip', eyeUnits], ['the polled chip', pollUnits], ...(units ? [] : [['the eye sensor\'s driver', polls ? pollSession : eyeSession]])]) {
    const r = await f();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
