// The TG bodies' field sensors (src/lab/tgsensors.mjs; docs/model-survey.md finding 195):
//   sensorUnits     the chips without firmware: the counts of the pressure chips give the air back through the
//                   firmware's formulas at three airs, the ready bit's order, the identifications, and the refusals
//                   (another address, register, length or value; a read before a conversion)
//   sensorSession   (firmware) a play session on the body of OM_EMU_MODEL (E145 by default; E129, E132): PER_IN's task
//                   waits, the pressure record says above water, 1013 hPa and an interval of 250 ms through the
//                   firmware's own getter, the measurements go on by themselves, one every 250 to 300 ms, a change of the
//                   chip's air comes into the record, and no "Failed WHOAMI" is printed; the controls: with the
//                   mutant no-pressinit the record stays 0 and the wait is answered again (S-IICWAIT), and on the TG-5s
//                   with an accelerometer of another identification (acc-id) the bus stays held and the measurements stop
//   node emu/test/test_tgsensors.mjs [--session]   (exit 1 on a failure)
import { createHash } from 'node:crypto';
import { Ms5849, Abs5, Compass, Lis331, SensorError } from '../src/lab/tgsensors.mjs';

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
  const NAMES = ['H-PRESSINIT', 'A-PRESS-1', 'S-PRESSCHIP', 'S-COMPASSCHIP', ...(MODEL === 'E145' ? [] : ['S-ACCCHIP'])];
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
  if (MODEL !== 'E145') {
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
