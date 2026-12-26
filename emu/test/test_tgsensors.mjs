// The TG bodies' field sensors (src/lab/tgsensors.mjs; docs/model-survey.md finding 195):
//   sensorUnits     the chips without firmware: the counts of the pressure chips give the air back through the
//                   firmware's formulas at three airs, the ready bit's order, the identifications, and the refusals
//                   (another address, register, length or value; a read before a conversion)
//   sensorSession   (firmware) a play session on the body of OM_EMU_MODEL (E145 by default; E129, E132): PER_IN's task
//                   waits, the pressure record says above water, 1013 hPa and an interval of 250 ms through the
//                   firmware's own getter, the measurements go on by themselves, one every 250 to 300 ms, a change of the
//                   chip's air comes into the record, and the compass is identified; the controls: with the
//                   mutant no-pressinit the record stays 0 and the wait is answered again (S-IICWAIT), and on the TG-5s
//                   with an accelerometer of another identification (acc-id) the bus stays held and the measurements stop
//                   the compass: COMPASS_MAIN reads the chip once per edge of the data-ready line while the pin is armed
//                   (E145: every measurement; the TG-5s wait ten times 16 ms in each run for an accelerometer sample
//                   that does not come), the getter's bearing is marked not valid with a constant field and valid once
//                   the field has turned; on E145, with gravity in the accelerometer's words, the bearing follows it; the
//                   control compass-still: no read; on the TG-5s no division by 0 in COMPASS_MAIN, and with the mutant
//                   no-accinit (the accelerometer module not initialised) three in each run
//   node emu/test/test_tgsensors.mjs [--session]   (exit 1 on a failure)
import { createHash } from 'node:crypto';
import { Ms5849, Abs5, Compass, compassCheck, Lis331, SensorError } from '../src/lab/tgsensors.mjs';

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
  refuse('the data twice', () => reg(c, 0x0c, 0x10, 9));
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
  return { checks: t.checks, bad: t.bad };
}

export async function sensorSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand } = await import('../bin/run.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, fact } = await import('../src/fw/model.mjs');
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
  const NAMES = ['H-GIOSLOTS', 'H-COMPASSINIT', 'A-COMPASS-1', 'H-PRESSINIT', 'A-PRESS-1', 'S-PRESSCHIP', 'S-COMPASSCHIP', ...(MODEL === 'E145' ? [] : ['S-ACCCHIP', 'H-ACCINIT'])];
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
  // the field as the camera would see it turned level by deg, at rest on it for ms; and over the sphere, for the calibration
  const level = (s, deg, ms) => { const a = deg * Math.PI / 180; s.sensors.compass.field = [200 * Math.cos(a), 200 * Math.sin(a), -230]; idle(s, ms); };
  const around = (s, from, to) => { for (let t = from; t < to; t++) { const th = t * Math.PI / 20, ph = Math.acos(1 - 2 * (t * 0.0247 % 1)); s.sensors.compass.field = [305 * Math.sin(ph) * Math.cos(th), 305 * Math.sin(ph) * Math.sin(th), 305 * Math.cos(ph)]; idle(s, 100); } };
  {
    const pl = open(), s = pl.session, chip = s.sensors.compass, gio = s.lab.sim.m.devices.gio_keys;
    // E145: gravity along the body's axis its orientation 0 has, in the words its sensor's sampler would write (D: 0x50041ebe)
    if (MODEL === 'E145') s.lab.sim.write(0x61abe5f6, Uint8Array.of(0, 0, 0, 0, 0, 0xc0));
    // the init sets 31 and 0, and the start 6, only where the identification is right; else each prints that it failed (D)
    ok(chip.modes.join() === '31,0,6', `${MODEL}: the compass's modes ${chip.modes}`);
    const n = { m: chip.measurements, r: chip.reads };
    idle(s, 2000);
    const m = chip.measurements - n.m, r = chip.reads - n.r, still = bearing(s);
    ok(m === 100 && (MODEL === 'E145' ? r === 100 : r >= 12 && r <= 14), `${MODEL}: ${r} reads of ${m} measurements in 2 s`);
    const edges = gio.log.filter(([, v]) => v === fact('compass').ready).length;
    ok(edges - chip.reads >= 0 && edges - chip.reads <= 1, `${MODEL}: ${chip.reads} reads, ${edges} edges to ready`);
    ok(still.valid === 0 && still.again === 0 && still.tenths > 0 && Math.floor(still.tenths / 10) === still.deg, `${MODEL}: a constant field's bearing ${JSON.stringify(still)}`);
    around(s, 0, 100);
    const turned = bearing(s);
    ok(turned.valid === 1 && turned.again === 1, `${MODEL}: after the turns ${JSON.stringify(turned)}`);
    let steps = '';
    if (MODEL === 'E145') {
      around(s, 100, 400);
      const at = [];
      for (let d = 0; d < 360; d += 10) { level(s, d, 300); if (d % 90 === 0) { idle(s, 1000); at.push(bearing(s).tenths / 10); } }
      steps = `, turned level by 90 each ${at.join(' ')}`;
      const by = at.slice(1).map((x, i) => (at[i] - x + 720) % 360);
      ok(by.every((x) => near(x, 90, 15)), `${MODEL}: the bearings of the field turned by 90 each: ${at.join(' ')}`);
    }
    console.log(`${MODEL}: compass ${r} reads of ${m} measurements, a constant field ${still.deg} valid ${still.valid}, after turns ${turned.deg} valid ${turned.valid}${steps}`);
    pl.close_session();
  }
  {
    const pl = open('compass-still'), s = pl.session;
    idle(s, 600);
    ok(s.sensors.compass.reads === 0 && bearing(s).tenths === 0, `${MODEL}, compass-still: ${s.sensors.compass.reads} reads, ${JSON.stringify(bearing(s))}`);
    pl.close_session();
  }
  if (MODEL !== 'E145') {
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
    const pl = open('acc-id'), s = pl.session;
    idle(s, 600);
    const n = times(s, 1500).length;
    ok(n === 0, `${MODEL}, acc-id: the bus held for good, and ${n} measurements in 1500 ms`);
    pl.close_session();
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
