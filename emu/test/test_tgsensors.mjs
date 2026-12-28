// The TG bodies' field sensors (src/lab/tgsensors.mjs; docs/model-survey.md findings 195 and 202):
//   sensorUnits     the chips without firmware: the counts of the pressure chips give the air back through the
//                   firmware's formulas at three airs, the ready bit's order, the identifications, and the refusals
//                   (another address, register, length or value; a read before a conversion)
//   sensorSession   (firmware) a play session on the body of OM_EMU_MODEL (E145 by default; E129, E132): PER_IN's task
//                   waits, the pressure record says above water, 1013 hPa and an interval of 250 ms through the
//                   firmware's own getter, the measurements go on by themselves, one every 250 to 300 ms, a change of the
//                   chip's air comes into the record, and the compass is identified; the controls: with the
//                   mutant no-pressinit the record stays 0 and the wait is answered again (S-IICWAIT), and on the TG-5s
//                   with an accelerometer of another identification (acc-id) the bus stays held and the compass's init waits for good
//                   the compass: COMPASS_MAIN reads the chip once per edge of the data-ready line, every measurement,
//                   and the getter's bearing is marked not valid with a constant field. The accelerometer (finding
//                   202): on E145 the firmware counts a sample every 80 ms and keeps the level one, on the TG-5s the
//                   chip is read every 10 ms and the module's own read gives a client 0, 1000, 0. Then the camera is
//                   turned about, and the bearing is valid and the heading less the roll within BEARING_NEAR degrees,
//                   level at four headings, rolled and with the lens up and down (POSES). The controls: with a chip
//                   the camera's iron leaves alone some of them are not; compass-still: no read; acc-still: no
//                   sample; on the TG-5s no division by 0 in COMPASS_MAIN, and with the mutant no-accinit (the
//                   accelerometer module not initialised) three in each run
//   node emu/test/test_tgsensors.mjs [--session]   (exit 1 on a failure)
import { createHash } from 'node:crypto';
import { Ms5849, Abs5, Compass, compassCheck, bodyIron, Lis331, SensorError } from '../src/lab/tgsensors.mjs';
import { bodyMatrix, inverse3, BODY_BYTES } from '../src/fw/compassbody.mjs';
import { fieldReading, FIELD } from '../src/lab/acc.mjs';

const throwsAs = (fn, cls) => { try { fn(); return false; } catch (e) { if (e instanceof cls) return true; throw e; } };
const near = (a, b, d) => Math.abs(a - b) <= d;
const tester = () => { const bad = []; let checks = 0; return { bad, ok: (c, what) => { checks++; if (!c) bad.push(what); }, get checks() { return checks; } }; };
const be = (b) => b.reduce((v, x) => v * 256 + x, 0);

export function sensorUnits() {
  const t = tester(), { ok } = t;
  for (const air of [{ hpa: 1013.25, celsius: 20 }, { hpa: 700, celsius: -10 }, { hpa: 2500, celsius: 35 }]) {
    const c = new Ms5849(0x76, air), get = (reg, n) => { c.write(0x76, Uint8Array.of(reg)); return c.read(0x76, n); };
    const w = Array.from({ length: 16 }, (_, i) => be(get(0xe0 + 2 * i, 2)));
    c.write(0x76, Uint8Array.of(0x18, 0xff));
    c.write(0x76, Uint8Array.of(0x20, 0, 6));
    ok(get(0x1e, 1)[0] === 0, 'E145 chip: not ready before the command');
    c.write(0x76, Uint8Array.of(0x4c));
    ok(get(0x1e, 1)[0] === 1, 'E145 chip: ready after it');
    const d = get(0x5c, 6), dt = be(d.slice(0, 3)) - w[7] * 256;
    const off = w[4] * 2 ** 16 + w[6] * dt / 2 ** 7, sens = w[3] * 2 ** 15 + w[5] * dt / 2 ** 8;
    const p = (be(d.slice(3)) * sens / 2 ** 21 - off) / 2 ** 13 / 10, temp = (2000 + dt * w[8] / 2 ** 23) / 100;
    ok(near(p, air.hpa, 0.05) && near(temp, air.celsius, 0.01), `E145 chip: ${p} hPa, ${temp} C for ${JSON.stringify(air)}`);
    c.write(0x76, Uint8Array.of(0x1c, 1));
    ok(get(0x1e, 1)[0] === 0, 'E145 chip: the write to 0x1c clears the ready bit');
    const a = new Abs5(0x28, air);
    a.write(0x28, Uint8Array.of(0xac));
    const b = a.read(0x28, 5);
    ok(b[0] === 0x40 && near(1000 + (be(b.slice(1, 3)) - 16712) * 0.084015, air.hpa, 0.05) && near((be(b.slice(3)) - 16384) * 0.003052, air.celsius, 0.01), `TG-5 chip: ${b} for ${JSON.stringify(air)}`);
  }
  const m = new Ms5849(), refuse = (what, fn) => ok(throwsAs(fn, SensorError), `refused: ${what}`);
  refuse('another address', () => m.write(0x77, Uint8Array.of(0x1e)));
  refuse('a read with no register named', () => m.read(0x76, 1));
  refuse('the data before a conversion', () => { m.write(0x76, Uint8Array.of(0x5c)); m.read(0x76, 6); });
  refuse('another set-up value', () => m.write(0x76, Uint8Array.of(0x20, 0, 7)));
  refuse('an unknown command', () => m.write(0x76, Uint8Array.of(0x40)));
  refuse('air outside the counts', () => { m.air.hpa = 1e6; m.write(0x76, Uint8Array.of(0x4c)); });
  const a = new Abs5();
  refuse('a TG-5 read before the command', () => a.read(0x28, 5));
  refuse('another TG-5 command', () => a.write(0x28, Uint8Array.of(0xad)));
  const c = new Compass(0x0c, [0x48, 0x04]), reg = (chip, at, r, n) => { chip.write(at, Uint8Array.of(r)); return chip.read(at, n).join(); };
  ok(reg(c, 0x0c, 0, 1) === '72' && reg(c, 0x0c, 1, 1) === '4', 'the compass\'s identification');
  refuse('the sensitivity bytes in mode 0', () => reg(c, 0x0c, 0x60, 3));
  c.write(0x0c, Uint8Array.of(0x31, 31));
  ok(reg(c, 0x0c, 0x60, 3) === '128,128,128', 'the sensitivity bytes in mode 31');
  // the measurements: a clock of the test's own, the line's levels; the data once, in each chip's byte order
  const clock = { t: 0, add(s) { this.s = s; } }, line = [];
  c.connect(clock, (on) => line.push(on));
  c.field = [200, -3, 0];
  c.write(0x0c, Uint8Array.of(0x31, 6));
  ok(clock.s.next() === 20e6 && !line.length, `the first measurement at ${clock.s.next()} ns`);
  refuse('the field before a measurement', () => reg(c, 0x0c, 0x10, 9));
  clock.s.fire(20e6);
  ok(clock.s.next() === 40e6 && line.join() === 'true', `the line ${line}, the next at ${clock.s.next()} ns`);
  refuse('10 bytes of the TG-5s\' chip', () => reg(c, 0x0c, 0x10, 10));
  ok(reg(c, 0x0c, 0x10, 9) === '1,200,0,253,255,0,0,0,0' && line.join() === 'true,false', 'the TG-5s\' data, low byte first, and the line back');
  ok(reg(c, 0x0c, 0x10, 9) === '0,200,0,253,255,0,0,0,0' && c.reads === 1 && c.again === 1 && line.length === 2, 'the data twice: the same, not ready');
  clock.s.fire(40e6);
  clock.s.fire(60e6);
  ok(reg(c, 0x0c, 0x10, 9).startsWith('3,'), 'a measurement not read before the next: overrun');
  c.write(0x0c, Uint8Array.of(0x31, 0));
  ok(clock.s.next() === Infinity, 'no measurement in the mode 0');
  const c5 = new Compass();
  c5.connect(clock, () => {});
  c5.field = [200, -3, 0];
  c5.write(0x0c, Uint8Array.of(0x31, 6));
  clock.s.fire(20e6);
  ok(reg(c5, 0x0c, 0x10, 10) === `1,0,200,255,253,0,0,0,${compassCheck(200, -3, 0) << 4},0`, 'E145\'s data, high byte first');
  // the checks the firmware's library computed for four fields (X: with a check of 0 it took the first two and left out
  // the others, whose check is 4)
  ok([[200, 0, -230], [0, 200, -230], [-200, 0, -230], [0, -200, -230]].map((f) => compassCheck(...f)).join() === '3,3,4,4', 'the check of E145\'s data');
  refuse('an unknown compass mode', () => c.write(0x0c, Uint8Array.of(0x31, 5)));
  const l = new Lis331();
  ok(reg(l, 0x18, 0x0f, 1) === '50', 'the accelerometer\'s identification');
  l.write(0x18, Uint8Array.of(0x20, 0x2f));
  refuse('another accelerometer set-up', () => l.write(0x18, Uint8Array.of(0x20, 0x27)));
  // its samples: none before the set-up, then one every 10 ms, 16 counts a mg, low byte first, and the line
  const up = [];
  l.regs.clear();
  l.connect(clock, (on) => up.push(on));
  ok(clock.s.next() === Infinity, 'no sample before the set-up');
  clock.t = 5e6;
  l.write(0x18, Uint8Array.of(0x20, 0x2f));
  l.write(0x18, Uint8Array.of(0x22, 2));
  ok(clock.s.next() === 15e6, `the first sample at ${clock.s.next()} ns`);
  refuse('a sample before the first', () => reg(l, 0x18, 0xa8, 6));
  l.sample = [-3, 1000, 2];
  clock.s.fire(15e6);
  ok(clock.s.next() === 25e6 && up.join() === 'true', `the sample's line ${up}, the next at ${clock.s.next()} ns`);
  refuse('the sample without the bit that counts on', () => reg(l, 0x18, 0x28, 6));
  refuse('two bytes of the sample', () => reg(l, 0x18, 0xa8, 2));
  const le = [-3, 1000, 2].flatMap((v) => [v * 16 & 0xff, v * 16 >> 8 & 0xff]).join();
  ok(reg(l, 0x18, 0xa8, 6) === le && up.join() === 'true,false', `the sample ${le} and the line back`);
  ok(reg(l, 0x18, 0xa8, 6) === le && l.reads === 1 && l.again === 1, 'the sample twice');
  refuse('a sample outside 16 bits', () => { l.sample = [0, 2100, 0]; clock.s.fire(25e6); });
  fieldUnits(ok, refuse);
  return { checks: t.checks, bad: t.bad };
}

// The field at the compass chip and the camera's iron. want: the bearing the firmware's library gives with that field
// and the gravity of the same tilt, called by itself with no magnet's offset (X, finding 202): the heading less the roll
const POSES = [[0, 0, 0], [90, 0, 0], [180, 0, 0], [270, 0, 0], [40, -15, 20], [250, 60, -35], [40, 0, 20], [40, 0, -35], [40, -90, 0], [40, 90, 0], [40, 180, 0]];
const bearingOf = (heading, roll) => (heading - roll + 720) % 360;
// the lens's bearing from the field and the way up alone, both along the chip's axes left, top and forward, which are
// right-handed: north is the field's level part, and east is north x up
function bearingFrom(field, up) {
  const dot = (a, b) => a.reduce((n, x, i) => n + x * b[i], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const k = dot(field, up), north = field.map((x, i) => x - k * up[i]), east = cross(north, up);
  return (Math.atan2(east[2], north[2]) * 180 / Math.PI + 360) % 360;
}
function fieldUnits(ok, refuse) {
  const round = (v) => v.map((x) => Math.round(x) + 0).join();
  const { north, down } = FIELD;
  ok(round(fieldReading(0, 0, 0)) === [0, -down, north].join(), `level, north: ${round(fieldReading(0, 0, 0))}`);
  ok(round(fieldReading(90, 0, 0)) === [north, -down, 0].join(), `level, east: ${round(fieldReading(90, 0, 0))}: north is on the left`);
  ok(round(fieldReading(180, 0, 0)) === [0, -down, -north].join() && round(fieldReading(270, 0, 0)) === [-north, -down, 0].join(), 'level, south and west');
  ok(round(fieldReading(0, 90, 0)) === [down, 0, north].join(), `the left side down, north: ${round(fieldReading(0, 90, 0))}: down is on the left`);
  ok(round(fieldReading(0, 0, 90)) === [0, -north, -down].join(), `the lens up, the back to the north: ${round(fieldReading(0, 0, 90))}`);
  ok(POSES.every(([h, r, p]) => Math.abs(Math.hypot(...fieldReading(h, r, p)) - Math.hypot(north, down)) < 1e-9), 'every pose keeps the field\'s length');
  // without a roll, the lens points to the heading whatever the pitch
  for (const [h, r, p] of POSES.filter((x) => !x[1])) {
    const tilt = [0, Math.cos(p * Math.PI / 180), Math.sin(p * Math.PI / 180)], b = bearingFrom(fieldReading(h, r, p), tilt);
    ok(Math.abs((b - h + 540) % 360 - 180) < 1e-6, `heading ${h}, pitch ${p}: the lens's bearing ${b}`);
  }
  // the iron: a matrix of the test's own, packed as the body's
  const M = [[14000, 500, -300], [-900, 17500, 250], [120, -640, 16800]], pack = (m) => {
    const b = new Uint8Array(BODY_BYTES), v = m.flat(), put = (i, h, ha, l, la) => { b[h] = ha === null ? ~(v[i] >> 8) : (v[i] >> 8) - ha; b[l] = la === null ? ~v[i] : v[i] - la; };
    [[20, null, 5, null], [21, 4, 17, null], [9, -55, 19, 102], [1, -82, 12, -38], [8, 106, 0, -32], [6, null, 22, null], [14, null, 4, -49], [16, null, 18, -127], [24, 55, 11, -85]].forEach((x, i) => put(i, ...x));
    b[23] = ~v.reduce((a, x) => a + x, 0); b[2] = v[6] + v[7] + v[8] - 70; b[26] = ~(v[1] + v[4] + v[7]);
    return b;
  };
  const got = bodyMatrix(pack(M));
  ok(JSON.stringify(got) === JSON.stringify(M.map((r) => r.map((x) => x / 16384))), `the packed matrix read back: ${JSON.stringify(got)}`);
  const wrong = [23, 2, 26, 5, 11].map((at) => { const b = pack(M); b[at] ^= 1; return bodyMatrix(b); });
  ok(wrong.every((x) => x === null) && bodyMatrix(pack(M).subarray(1)) === null, 'a check byte or a low byte changed: refused (the high bytes are in no check)');
  const v = [120, -230, 155], mul = (m, x) => m.map((r) => r.reduce((n, a, i) => n + a * x[i], 0));
  ok(mul(got, bodyIron(got)(v)).every((x, i) => Math.abs(x - v[i]) < 1e-9), 'the matrix of the chip\'s words is the field');
  // with a turn, axes 2, 0, 1 and the first negated: T w = (-w2, w0, w1), and the matrix of it is T v
  const T = (w) => [-w[2], w[0], w[1]], w = bodyIron(got, [2, 0, 1, 1, 0, 0])(v);
  ok(mul(got, T(w)).every((x, i) => Math.abs(x - T(v)[i]) < 1e-9), 'and after the task\'s turn too');
  ok(inverse3([[1, 2, 3], [2, 4, 6], [0, 0, 1]]) === null, 'no inverse of a singular matrix');
  refuse('a turn that uses an axis twice', () => bodyIron(got, [0, 0, 1, 0, 0, 0]));
}

const BEARING_NEAR = 1.5;                 // degrees: what the library's own search for the offset leaves (X: at most 0.6)
export async function sensorSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, fact } = await import('../src/fw/model.mjs');
  const { BOARD, boardKnows } = await import('../src/fw/board.mjs');
  const { cpuFaultsDoc, resetCpuFaultHits } = await import('../src/core/cpufaults.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: 'auto', ...(mutant && { x_mutant: mutant }) }, env);
    pl.open_session();
    return pl;
  };
  const f = fact('pressure'), half = (b, o) => (b[o] | b[o + 1] << 8) << 16 >> 16;
  // the record through a reader of the firmware's, its getter or the service of the camera application that calls it
  // (0xf003f, D), and the interval's word
  const SERVICE = { E145: 0x502af1bd, E129: 0x5029e369, E132: 0x5029f58f }[MODEL];
  const get = (s, reader = f.get) => {
    const buf = s.lab.alloc(new Uint8Array(0x200), 16);
    s.lab.call(reader, { a0: buf }, null, null, 20000);
    const b = s.lab.sim.read(buf, 4);
    return { above: half(b, 0), hpa: half(b, 2), interval: half(s.lab.sim.read(f.interval, 2), 0) };
  };
  const idle = (s, ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 10e6)); };
  // the lab times (ms) the chip took a conversion command at, over ms of idling
  const times = (s, ms) => {
    const chip = s.sensors.pressure, own = chip.write.bind(chip), at = [];
    chip.write = (addr, data) => { const n = chip.conversions; own(addr, data); if (chip.conversions !== n) at.push(s.lab.lab_time() / 1e6); };
    idle(s, ms);
    delete chip.write;
    return at;
  };
  const TG5 = MODEL !== 'E145', acc = fact('acc');
  const NAMES = ['H-GIOSLOTS', 'H-COMPASSINIT', 'A-COMPASS-1', 'H-PRESSINIT', 'A-PRESS-1', 'S-PRESSCHIP', 'S-COMPASSCHIP', 'H-ACCINIT', 'H-SLOPEINIT', 'H-ROTINIT', 'A-ACC-3', ...(TG5 ? ['S-ACCCHIP'] : ['S-ACCSAMPLE'])];
  {
    const pl = open(), s = pl.session, lab = s.lab, used = pl.stand_ins_in_use();
    idle(s, 600);
    const r = get(s), at = times(s, 2000), gaps = at.slice(1).map((x, i) => x - at[i]);
    ok(lab.nk.state(s.sensors.tid) === 4 && s.sensors.sends === 1, `${MODEL}: PER_IN's task waits, one send to PER_PRESSURE (${s.sensors.sends})`);
    ok(r.above === 1 && r.interval === 250, `${MODEL}: above water ${r.above}, interval ${r.interval}`);
    ok(JSON.stringify(get(s, SERVICE)) === JSON.stringify(r), `${MODEL}: the service 0xf003f gives ${JSON.stringify(get(s, SERVICE))}, the getter ${JSON.stringify(r)}`);
    ok(near(r.hpa, 1013, 1), `${MODEL}: the record's pressure ${r.hpa} hPa`);
    ok(at.length >= 7 && gaps.every((g) => g >= 250 && g <= 300), `${MODEL}: the measurements' distances ${gaps.map((g) => g.toFixed(1)).join(' ')} ms`);
    s.sensors.pressure.air.hpa = 900;
    idle(s, 5000);                         // E145's record follows by halves (956 after one measurement, X)
    ok(near(get(s).hpa, 900, 1), `${MODEL}: the chip's air at 900 hPa, the record ${get(s).hpa}`);
    ok(NAMES.every((x) => used.includes(x)) && !used.includes('S-IICWAIT') && lab.iic_answered === 0, `${MODEL}: in use ${NAMES.filter((x) => used.includes(x)).join(' ')}, waits answered ${lab.iic_answered}`);
    console.log(`${MODEL}: ${r.hpa} hPa, above water ${r.above}, interval ${r.interval} ms, measurements ${gaps.map((g) => g.toFixed(0)).join(' ')} ms apart`);
    pl.close_session();
  }
  {
    const pl = open('no-pressinit'), s = pl.session, r = get(s), used = pl.stand_ins_in_use();
    ok(!s.sensors && r.above === 0 && r.interval === 0 && r.hpa === 0, `${MODEL}, no-pressinit: the record ${JSON.stringify(r)}`);
    ok(s.lab.iic_answered > 0 && used.includes('S-IICWAIT') && !NAMES.some((x) => used.includes(x)), `${MODEL}, no-pressinit: waits answered ${s.lab.iic_answered}`);
    pl.close_session();
  }
  // the compass: its getter's six halves, bearing, valid, the two angles, 10 x bearing, valid (D)
  const bearing = (s) => {
    const buf = s.lab.alloc(new Uint8Array(0x20), 16);
    s.lab.call({ E145: 0x50047951, E129: 0x50047390, E132: 0x5004736c }[MODEL], { a0: buf }, null, null, 20000);
    const b = s.lab.sim.read(buf, 12);
    return { deg: half(b, 0), valid: half(b, 2), tenths: half(b, 8), again: half(b, 10) };
  };
  // the camera turned about for 30 s, for the library's search for the offset
  const about = (s) => { for (let i = 0; i < 300; i++) { const a = i / 20; s.tilt_input(170 * Math.sin(a * 0.73), 80 * Math.sin(a * 0.41), a * 40 % 360); idle(s, 100); } };
  // [the greatest distance from what the poses want, all valid, the bearings]
  const bearings = (s) => {
    const got = POSES.map(([h, r, p]) => { s.tilt_input(r, p, h); idle(s, 1500); return bearing(s); });
    return [Math.max(...got.map((b, i) => Math.abs((b.tenths / 10 - bearingOf(POSES[i][0], POSES[i][1]) + 540) % 360 - 180))), got.every((b) => b.valid === 1 && b.again === 1), got.map((b) => b.tenths / 10).join(' ')];
  };
  // the last sample as the module's readers get it: E145's cache (0x61abe5f6, D), the TG-5s' read by a client of its own
  // (register 0x5004180a, then 0x50041930, D: the handle and four words)
  const level = (s) => {
    const { lab } = s;
    if (!TG5) { const b = lab.sim.read(0x61abe5f6, 6); return [0, 2, 4].map((o) => half(b, o)); }
    const [reg, read] = { E129: [0x5004180a, 0x50041930], E132: [0x500417e6, 0x5004190c] }[MODEL], buf = lab.alloc(new Uint8Array(0x20), 16);
    if (s.test_client === undefined) { s.test_client = lab.call(reg, { d0: 10, d1: 0, a0: 0 }, null, null, 20000).d0 & 0xffff; idle(s, 100); }
    lab.call(read, { d0: s.test_client, a0: buf }, null, null, 20000);
    return [0, 4, 8].map((o) => lab.sim.u32(buf + o) | 0);
  };
  const taken = (s) => (TG5 ? s.sensors.acc.reads : s.lab.sim.u32(acc.counter));
  {
    const pl = open(), s = pl.session, chip = s.sensors.compass;
    // the init sets 31 and 0, and the start 6, only where the identification is right; else each prints that it failed (D)
    ok(chip.modes.join() === '31,0,6', `${MODEL}: the compass's modes ${chip.modes}`);
    const n = { m: chip.measurements, r: chip.reads, a: taken(s) };
    idle(s, 2000);
    const m = chip.measurements - n.m, r = chip.reads - n.r, a = taken(s) - n.a, still = bearing(s);
    ok(m === 100 && near(r, 100, 1), `${MODEL}: ${r} reads of ${m} measurements in 2 s`);
    ok(near(a, TG5 ? 200 : 25, 1), `${MODEL}: ${a} accelerometer samples in 2 s`);
    const pins = ['compass_int', 'acc_int'].filter(boardKnows).map((k) => BOARD[k].pin), kept = s.lab.sim.m.devices.gio_keys.log.filter(([pin]) => pins.includes(pin)).length;
    ok(pins.length === (TG5 ? 2 : 1) && kept === 0, `${MODEL}: the pins ${pins} of the chips' data-ready lines leave no record: ${kept} kept`);
    const at = level(s);
    ok(at.join() === (TG5 ? '0,1000,0' : '0,-16384,0'), `${MODEL}: the level sample ${at}`);
    ok(still.valid === 0 && still.again === 0 && Math.abs((still.tenths / 10 + 180) % 360 - 180) < 5 && Math.floor(still.tenths / 10) === still.deg, `${MODEL}: a constant field's bearing ${JSON.stringify(still)}`);
    about(s);
    const [far, valid, seen] = bearings(s);
    ok(far <= BEARING_NEAR && valid, `${MODEL}: the bearings ${seen}, up to ${far.toFixed(1)} from ${POSES.map(([h, x]) => bearingOf(h, x)).join(' ')}, all valid ${valid}`);
    console.log(`${MODEL}: compass ${r} reads of ${m} measurements, ${a} accelerometer samples in 2 s, level ${at}; after the turns ${seen}`);
    pl.close_session();
  }
  {
    // the control: a chip the camera's iron leaves alone
    const pl = open(), s = pl.session;
    s.sensors.compass.iron = (v) => v;
    idle(s, 600);
    about(s);
    const [far, , seen] = bearings(s);
    ok(far > 2 * BEARING_NEAR, `${MODEL}, no iron: the bearings ${seen}, up to ${far.toFixed(1)} off`);
    pl.close_session();
  }
  {
    const pl = open('compass-still'), s = pl.session;
    idle(s, 600);
    ok(s.sensors.compass.reads === 0 && bearing(s).tenths === 0, `${MODEL}, compass-still: ${s.sensors.compass.reads} reads, ${JSON.stringify(bearing(s))}`);
    pl.close_session();
  }
  {
    const pl = open('acc-still'), s = pl.session, n = taken(s);
    idle(s, 600);
    ok(taken(s) === n && s.acc.gauge().horizon === 0, `${MODEL}, acc-still: ${taken(s) - n} samples`);
    s.tilt_input(20, 0);
    idle(s, 600);
    ok(Math.abs(s.acc.gauge().horizon) < 5, `${MODEL}, acc-still: rolled by 20, the gauge ${JSON.stringify(s.acc.gauge())}`);
    pl.close_session();
  }
  if (TG5) {
    // the compass scales the accelerometer's samples by the divisors its module's init sets (H-ACCINIT); without it, the
    // control, every run of COMPASS_MAIN divides by 0
    for (const mutant of [undefined, 'no-accinit']) {
      resetCpuFaultHits();
      const pl = open(mutant), s = pl.session;
      idle(s, 1000);
      const { hits } = cpuFaultsDoc(), n = hits['A-CPU-DIV0']?.count ?? 0, reads = s.sensors.compass.reads;
      ok(reads > 3 && (mutant ? n >= 3 * (reads - 1) : !Object.keys(hits).length), `${MODEL}${mutant ? `, ${mutant}` : ''}: CPU assumptions ${JSON.stringify(hits)} in ${reads} runs of the compass`);
      ok(pl.stand_ins_in_use().includes('H-ACCINIT') === !mutant, `${MODEL}${mutant ? `, ${mutant}` : ''}: H-ACCINIT listed`);
      pl.close_session();
    }
    // another identification: the driver leaves the bus held (S-ACCCHIP), which the compass's init then waits for
    let said = '';
    try { open('acc-id').close_session(); } catch (e) { said = e.message; }
    ok(/all tasks blocked/.test(said), `${MODEL}, acc-id: ${said.slice(0, 200) || 'it opened'}`);
  }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = [sensorUnits(), ...(process.argv.includes('--session') ? [await sensorSession()] : [])];
  const bad = runs.flatMap((r) => r.bad), checks = runs.reduce((n, r) => n + r.checks, 0);
  for (const b of bad) console.log(`FAIL ${b}`);
  console.log(`${checks - bad.length}/${checks} checks`);
  process.exit(bad.length ? 1 : 0);
}
