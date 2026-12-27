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
//                driver, the state 0 at the start and the setter called. E147: no such driver (eyeDriver null), H-EYESTATE
//   node emu/test/test_eyedrv.mjs [--units]          (OM_EMU_MODEL=E146)
const PIN_BODIES = new Set(['E143', 'E146']), EYE_SET = 0x50050EFD, EYE_WORD = 0xA32C1F44, EYE_EVENT = 0x02022301;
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

async function run({ mutant = null, device = null, more = null } = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, ...(mutant && { x_mutant: mutant }), ...(device && { device }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, word = () => lab.sim.read(A(EYE_WORD), 1)[0], events = [], setter = [];
  lab.observe(A(PUBLISH), (l, r) => { if (r.d0 >>> 0 === EYE_EVENT) events.push(r.d1 & 0xFF); }, 'test: the eye event');
  lab.observe(A(EYE_SET), (l, r) => setter.push(r.d0 & 0xFF), 'test: the eye-state setter');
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

export async function eyeSession() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { MODEL } = await import('../src/fw/model.mjs');
  const LABELS = ['H-EYESTART', 'H-EYEPIN', 'S-EYECHIP'], here = PIN_BODIES.has(MODEL);
  const switched = (r, first) => r.steps.length === 3 && r.steps.every((x, i) => !x.err && x.changed && x.state === [first, 3 - first, first][i] && x.device === (x.state === EVF ? 'evf' : 'tft') && x.events.join() === String(x.state));
  // the driver's check of its chip: its enable register cleared behind its back, 1.5 s
  const n = await run({ more: here ? (pl, s) => {
    const chip = s.eye_sensor.chip, w0 = chip.writes;
    chip.regs.set(ENABLE, 0);
    pl.run_input({ type: 'token', token: 'WAIT:1500' });
    return { enable: chip.regs.get(ENABLE), writes: chip.writes - w0 };
  } : null });
  ok(switched(n, EVF), `${MODEL}: the eye, the eye and LV: ${J(n.steps)}`);
  if (!here) {
    ok(n.eye === null && n.state === 0 && n.setter.join() === '2,1,2' && n.used.includes('H-EYESTATE') && !LABELS.some((l) => n.used.includes(l)), `${MODEL}: no driver with the pin's interrupt: H-EYESTATE's setter: ${J([n.eye, n.state, n.setter])}`);
    return t;
  }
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
  for (const [name, f] of [['the eye sensor\'s rule and chip', eyeUnits], ...(units ? [] : [['the eye sensor\'s driver', eyeSession]])]) {
    const r = await f();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
