// iAUTO's exposure plan (src/lab/camapp.mjs sceneStart, S-EXPOSE; docs/hle-gaps/4.3.md), no ROM check beyond the
// session's own:
//   sceneStartUnits  (firmware-free) the rule on a made-up head of the scene recognition's task, its call in the 32-bit
//                 and the 16-bit form: the function, the start scene and the call's register bytes; none or two refused
//   iautoSession  a body with the dial's iAUTO, on it from P: the plan gives the Tv and Av it gave at P, for the same
//                 scene (the start scene's program is P's), and S2 a picture with P's exposure time and f-number in
//                 its Exif. The control, the mutant no-scenestart (the ring of recognized scenes empty, as
//                 before): the plan names no program and S2 stops by name at the Exif's denominator 0
// Run alone: OM_EMU_MODEL=E118 node emu/test/test_iauto.mjs [units|session] (E118, E120 or E122; exit 1 on a failure).
import { fileURLToPath } from 'node:url';
import { sceneStart } from '../src/lab/camapp.mjs';
import { openVolume } from '../refs/volume.mjs';
import { readExif } from '../refs/exif.mjs';
import { partNamed } from './testrun.mjs';

const TV = 41002, AV = 41018;                                  // the settings the plan's Tv and Av are published to

export function sceneStartUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`sceneStart: ${what}`); };
  const abs = [0, 0x10, 0, 0xA0];
  const put = (b, o, wide, target) => {
    const code = [0xF8, 0xFE, 0xE4, 0x00, ...[0, 1, 2].flatMap(() => [0xFC, 0x82, ...abs]), 0xFC, 0x81, ...abs, 0x80, 3];
    const rel = target - (o + code.length);
    code.push(...(wide ? [0xDD, rel & 255, rel >> 8 & 255, rel >> 16 & 255, rel >>> 24] : [0xCD, rel & 255, rel >> 8 & 255]), 0xF0, 48);
    b.set(code, o);
    return b;
  };
  const image = () => new Uint8Array(0x1000).fill(0xCB), threw = (b) => { try { sceneStart(b); return ''; } catch (e) { return e.message; } };
  for (const wide of [true, false]) {
    const v = sceneStart(put(image(), 0x203, wide, 0xC00));
    ok(v.init === 0x50000C00 && v.scene === 3 && v.save.join() === '240,48', `the ${wide ? 32 : 16}-bit call: ${JSON.stringify(v)}`);
  }
  ok(/: 0 heads/.test(threw(image())) && /: 2 heads/.test(threw(put(put(image(), 0x203, true, 0xC00), 0x403, false, 0xC00))), 'none, or two: refused');
  return { checks, bad };
}

export async function iautoSession() {
  const { MODEL, fact } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  // P, then iAUTO, then S1 and S2: the plan's published values at both, the pictures' Exif, the stop
  const run = (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, ca = s.camapp, names = s.status().mode_dial_positions.map((p) => p.name);
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const s16 = (id) => lab.call(fact('exif_shot').settings, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 << 16 >> 16, values = () => [s16(TV), s16(AV)];
      const shoot = () => { for (const [k, d, ms] of [['s1', 'down', 500], ['s2', 'down', 500], ['s2', 'up', 0], ['s1', 'up', 1500]]) { s.key(k, d); ca.pump(); idle(ms); } };
      const dial = (name) => { s.switch_input('mode_dial', names.indexOf(name)); ca.pump(); idle(500); };
      idle(1500);
      dial('P');
      shoot();
      const p = values(), out = { p, auto: null, exif: [], stop: null };
      dial('I_AUTO');
      out.auto = values();
      try {
        shoot();
        const v = openVolume((lba, n) => s.storage.card.read(lba, n));
        out.exif = ca.images.map((i) => readExif(v.data(v.find(i.file.path.slice(3).replaceAll('\\', '/')))).exif).map((e) => [e.get(0x829A), e.get(0x829D)]);
      } catch (e) { out.stop = e.message; }
      return out;
    } finally { try { pl.close_session(); } catch { /* closed */ } }
  };
  try {
    const a = run(null), [p, i] = a.exif;
    ok(a.stop === null && a.exif.length === 2, `S2 at P and at iAUTO: ${a.stop ?? 'no stop'}, ${a.exif.length} pictures, not two`);
    ok(a.auto.join() === a.p.join() && a.auto[0] > 0 && a.auto[1] > 0, `iAUTO's Tv and Av ${a.auto}, not P's ${a.p}`);
    ok(p && i && i.every((v) => v?.[0] > 0 && v[1] > 0) && JSON.stringify(i) === JSON.stringify(p), `iAUTO's exposure time and f-number in the file ${JSON.stringify(i)}, not P's ${JSON.stringify(p)}`);
    const c = run('no-scenestart');
    ok(/S-EXIFPRM: the conversions of Tv .* left a denominator 0/.test(c.stop ?? '') && c.auto.join() !== c.p.join(), `the mutant no-scenestart: ${c.stop ?? 'no stop'}, iAUTO's Tv and Av ${c.auto}, P's ${c.p}`);
  } catch (e) { ok(false, `threw ${e.stack ?? e}`); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OM_EMU_CARD ??= 'off';
  const parts = { units: ['iAUTO\'s start scene by rule', sceneStartUnits], session: ['iAUTO\'s exposure plan', iautoSession] };
  partNamed(process.argv[2], Object.keys(parts));
  let failed = 0;
  for (const [k, [name, run]] of Object.entries(parts)) {
    if (process.argv[2] && process.argv[2] !== k) continue;
    const r = await run();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
