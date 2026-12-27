// The accelerometer stand-in (src/lab/acc.mjs). Its sample, without firmware:
//   accUnits  the body's reading of a tilt (level: 1 g up; roll and pitch: the x and z components the gauge's getter
//             reads back as -asin), the axis table's inverse (E143's {1, -2, 3}: sensor y = -body y) round-tripped
//             through the firmware's remap, a non-permutation and a sample past 16 bits refused, and A-ACC-2's range
//             (45 degrees either way, the body's y axis dominant) with its reasons; with PER_ROTATE (--rotate on) the
//             whole range, roll within 180 and pitch within 90 degrees, and the readings PER_ROTATE turns on (portrait:
//             1 g along the body's x axis; the lens down: along z)
// and in a session on a body that runs it (OM_EMU_MODEL; docs/hle-gaps/4.4.md 4.4.18):
//   accSession  the probe's register accesses, the level sample in the body's own axes (E148's table {-1, 2, 3}: 0,
//               +16384, 0), the gauge's getter and the orientation after tilts, and Setup's Level Adjust: Adjust takes
//               its samples, stores the tilted one as the user's pose, and the camera is back on the shooting screen.
//               Control: with no sample delivered (acc-still) the camera stays in Adjust
//   gaugeSession  the same on the TG bodies (fact 'acc' form: E145, E129, E132; docs/model-survey.md finding 202), whose
//               menus' way to Level Adjust is not known: the gauge's getter and the orientation after tilts, the names
//               the session reports, and the tilt with a heading; --rotate off, the control: no orientation
//   node emu/test/test_acc.mjs [--session]
import { accOf, bodyReading, sensorOf, bodyOf, tiltRefusal, AccError, TILT_MAX_DEG, ROLL_MAX_DEG, PITCH_MAX_DEG } from '../src/lab/acc.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e instanceof cls) return true; throw e; } };
const near = (a, b, eps = 1e-9) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= eps);

export function accUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const AXES = [1, -2, 3], G = 16384;
  ok(near(bodyReading(0, 0, G), [-0, G, -0]), 'level: 1 g along the body\'s y axis');
  ok(JSON.stringify(sensorOf(bodyReading(0, 0, G), AXES)) === JSON.stringify([0, -G, 0]), 'level in the sensor\'s axes is the pose-0 reference (0, -16384, 0)');
  const r = bodyReading(10, 0, 1), p = bodyReading(0, 10, 1);
  ok(Math.abs(-Math.asin(r[0]) * 180 / Math.PI - 10) < 1e-9 && Math.abs(r[2]) < 1e-12, 'roll 10: -asin(x) is 10 degrees, z is 0');
  ok(Math.abs(-Math.asin(p[2]) * 180 / Math.PI - 10) < 1e-9 && Math.abs(p[0]) < 1e-12, 'pitch 10: -asin(z) is 10 degrees, x is 0');
  ok(Math.abs(Math.hypot(...bodyReading(-4.5, 7.5, 1)) - 1) < 1e-12, 'a tilt keeps the reading 1 g long');
  for (const [roll, pitch] of [[5, 0], [-3, 6], [2, -9]]) {
    const body = bodyReading(roll, pitch, G), s = sensorOf(body, AXES);
    ok(near(bodyOf(s, AXES), body, 0.5), `roll ${roll} pitch ${pitch}: the remap of the sample gives the body's reading back (within rounding)`);
  }
  ok(JSON.stringify(sensorOf([1, 2, 3], [3, -1, 2])) === JSON.stringify([-2, 3, 1]), 'another permutation with signs inverts');
  ok(throwsAs(() => sensorOf([0, G, 0], [1, 1, 3]), AccError), 'an axis table that is not a permutation is refused');
  ok(throwsAs(() => sensorOf([0, 40000, 0], AXES), AccError), 'a sample past 16 bits is refused');
  ok(tiltRefusal(0, 0) === null && tiltRefusal(TILT_MAX_DEG, 0) === null && tiltRefusal(-30, 30) === null, 'level, 45 degrees of roll and (-30, 30) are taken');
  ok(/A-ACC-2/.test(tiltRefusal(46, 0) ?? '') && /A-ACC-2/.test(tiltRefusal(0, -50) ?? ''), 'beyond 45 degrees is refused under A-ACC-2');
  ok(/dominant/.test(tiltRefusal(45, 45) ?? ''), '(45, 45): the body\'s y axis is not dominant, refused');
  ok(/numbers/.test(tiltRefusal(Number.NaN, 0) ?? ''), 'NaN is refused');
  ok(tiltRefusal(90, 0, true) === null && tiltRefusal(-ROLL_MAX_DEG, PITCH_MAX_DEG, true) === null && tiltRefusal(45, 45, true) === null, 'with PER_ROTATE: 90, (-180, 90) and (45, 45) are taken');
  ok(/within 180/.test(tiltRefusal(181, 0, true) ?? '') && /within 90/.test(tiltRefusal(0, -91, true) ?? ''), 'with PER_ROTATE: beyond 180 of roll or 90 of pitch is refused');
  ok(near(bodyReading(90, 0, 1), [-1, Math.cos(Math.PI / 2), -0], 1e-12) && near(bodyReading(0, -90, 1), [-0, Math.cos(Math.PI / 2), 1], 1e-12), 'roll 90: 1 g along -x; pitch -90: along +z');
  return { checks, bad };
}

const SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP';
// the keys to Level Adjust's Adjust, by the body's menu (X): on E143, E146, E147 and E148 the fourth row of Setup's last
// page; on E144, E139 and E137 the third row of the custom menu's J1, on E142 and E140 the second row of its last section
const DOWNS = (n) => Array(n).fill('down');
const J1 = ['menu', 'left', ...DOWNS(4), 'right', 'up', 'up', 'right', 'down', 'down', 'ok', 'down', 'ok'];
const LAST = ['menu', 'left', ...DOWNS(5), 'right', 'up', 'right', 'down', 'ok', 'down', 'ok'];
const TO_ADJUST = { E144: J1, E139: J1, E137: J1, E142: LAST, E140: LAST };
const SETUP = ['menu', 'right', 'right', 'right', 'right', 'right', ...DOWNS(3), 'ok', 'down', 'ok'];
// [roll, pitch, the getter's horizon and vertical (0.1 degree: the roll, and a third of the pitch), the orientation's
// EXIF code]
const TILTS = [[5, 0, 50, 0, 1], [-3, 6, -30, 20, 1], [0, -9, 0, -30, 1], [90, 0, null, 0, 8], [180, 0, null, 0, 3], [0, 0, 0, 0, 1]];
export async function accSession() {
  const bad = [], J = JSON.stringify;
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openSession } = await import('../host/session.mjs');
  const ACC = accOf();
  const near2 = (a, b) => b === null || Math.abs(a - b) <= 2;
  const { A, MODEL } = await import('../src/fw/model.mjs');
  // the data-object read 0x500417da and the user pose kinds x, y, z, temperature that Adjust writes (D, as
  // checks/check_level.mjs)
  const STORE_READ = A(0x500417DA), USER_POSE = [0x4EBA, 0x4ECA, 0x4EDA, 0x4EEA];
  // Level Adjust at a tilt, as its user pose is then not the level one: the camera is back on the shooting screen, and
  // MENU opens the menu and leaves it (E144's and the others' custom menu has a level more): [the failed step or null,
  // the samples it took]
  const back = [`expect:gui=${SHOOTING}`, 'menu', 'menu', ...(TO_ADJUST[MODEL] ? ['menu'] : []), 'wait:1000', `expect:gui=${SHOOTING}`];
  const adjust = (s) => {
    const acc = s.player.session.acc, n0 = acc.samples;
    for (const t of ['tilt:roll=2,pitch=-3', ...(TO_ADJUST[MODEL] ?? SETUP), 'wait:3000', ...back]) {
      const r = s.step(t);
      if (!r.ok) return [`${t}: ${r.error}`, acc.samples - n0];
    }
    return [null, acc.samples - n0];
  };
  const s = await openSession({ nvram: 'off', say: () => {} });
  try {
    const acc = s.player.session.acc;
    s.step('wait:500');
    ok(J(acc.reg_log) === J([['open', ...ACC.dev], ['read', ...ACC.who_am_i], ...ACC.setup.map((w) => ['write', ...w]), ['close', ACC.dev[0]]]), `the probe's accesses ${J(acc.reg_log)}`);
    ok(J(acc.level) === J(sensorOf(bodyReading(0, 0, 16384), acc.axes)), `the level sample ${J(acc.level)}, the axis table ${J(acc.axes)}`);
    for (const [roll, pitch, horizon, vertical, exif] of TILTS) {
      const r = s.step(`tilt:roll=${roll},pitch=${pitch}`), g = acc.gauge(), turn = acc.status().rotation;
      ok(r.ok && near2(g.horizon, horizon) && near2(g.vertical, vertical) && g.horizon_ok === 1 && g.vertical_ok === 1 && turn?.exif === exif,
        `roll ${roll}, pitch ${pitch}: the gauge ${J(g)}, the orientation ${J(turn)}, want ${horizon}, ${vertical}, EXIF ${exif} ${r.error ?? ''}`);
    }
    const [err, n] = adjust(s), lab = s.player.session.lab;
    ok(err === null && n > 12, `Level Adjust: ${err ?? ''} ${n} samples`);
    const pose = USER_POSE.map((k) => (lab.call(STORE_READ, { d0: k, d1: 0, a0: 0 }, null, null, 20000).d0 << 16) >> 16);
    ok(J(pose) === J([...sensorOf(bodyReading(2, -3, 16384), acc.axes), 250]), `the store's user pose 0 ${J(pose)}, want the adjusted sample and 25.0 degC`);
  } finally { s.close(); }
  const c = await openSession({ nvram: 'off', say: () => {} });
  try {
    c.player.session.acc.mutant = 'acc-still';
    const [err] = adjust(c);
    ok(/^expect:gui/.test(err ?? ''), `control: without samples Adjust does not end: ${err ?? 'it ended'}`);
  } finally { c.close(); }
  return { checks, bad };
}

export async function gaugeSession() {
  const bad = [], J = JSON.stringify;
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openSession } = await import('../host/session.mjs');
  const { form } = accOf();
  const s = await openSession({ nvram: 'off', say: () => {} });
  try {
    const ss = s.player.session, { acc } = ss;
    s.step('wait:500');
    for (const [roll, pitch, horizon, vertical, exif] of [...TILTS, [-90, 0, null, 0, 6]]) {
      const r = s.step(`tilt:roll=${roll},pitch=${pitch}`), g = acc.gauge(), turn = acc.status().rotation;
      ok(r.ok && (horizon === null || Math.abs(g.horizon - horizon) <= 2) && Math.abs(g.vertical - vertical) <= 2 && g.horizon_ok === 1 && g.vertical_ok === 1 && turn?.exif === exif,
        `roll ${roll}, pitch ${pitch}: the gauge ${J(g)}, the orientation ${J(turn)}, want ${horizon}, ${vertical}, EXIF ${exif} ${r.error ?? ''}`);
    }
    const r = s.step('tilt:roll=0,pitch=0,heading=90');
    ok(r.ok && ss.sensors.heading === 90, `tilt with heading=90: ${r.error ?? ss.sensors.heading}`);
    ok(s.step('tilt:roll=10').ok && ss.sensors.heading === 90, `a tilt without a heading keeps it: ${ss.sensors.heading}`);
    const used = s.player.stand_ins_in_use(), want = { request: ['H-ACCINIT', 'S-ACCSAMPLE', 'A-ACC-1', 'A-ACC-2'], pin: ['H-ACCINIT', 'S-ACCCHIP'] }[form], not = { request: ['S-ACCREG', 'S-ACCCHIP'], pin: ['S-ACCREG', 'S-ACCSAMPLE'] }[form];
    ok([...want, 'H-SLOPEINIT', 'H-ROTINIT', 'A-ACC-3'].every((x) => used.includes(x)) && !not.some((x) => used.includes(x)), `in use: ${used.filter((x) => /ACC|SLOPE|ROT/.test(x)).join(' ')}`);
    const no = s.step('tilt:roll=0,heading=360');       // last: a refused step ends the run
    ok(!no.ok && ss.sensors.heading === 90, `heading=360 is refused: ${no.error ?? 'taken'}`);
  } finally { s.close(); }
  const c = await openSession({ nvram: 'off', rotate: 'off', say: () => {} });
  try {
    c.step('wait:500');
    const r = c.step('tilt:roll=5'), g = c.player.session.acc.gauge(), no = c.step('tilt:roll=90');
    ok(!no.ok && r.ok && Math.abs(g.horizon - 50) <= 2 && !c.player.session.acc.status().rotation && !c.player.stand_ins_in_use().includes('H-ROTINIT'), `--rotate off: roll 90 ${no.ok ? 'taken' : 'refused'}, roll 5 ${J(g)}`);
  } finally { c.close(); }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes('--session')) {
  const u = await (accOf().form ? gaugeSession : accSession)();
  console.log(`the accelerometer in play: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const u = accUnits();
  console.log(`accelerometer sample units: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exitCode = u.bad.length ? 1 : 0;
}
