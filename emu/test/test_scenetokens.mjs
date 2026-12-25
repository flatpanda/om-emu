// The scene: tokens given up front, checked before the boot (host/session.mjs newScene) against the scene the body's
// session starts with (play.mjs new_scene): a body's built-in lens, the lens asked for, or none. No firmware is read:
// openSession checks the tokens first, and an option it refuses right after them (--cpu-faults nope) stands for the
// boot, so a list of tokens is taken where that option is what it complains of.
//   sceneTokenUnits  a process per body and lens: the TG-7, the TG-5 and its industrial version take a focal length of
//                    their built-in lens (5 mm) and one past it (500 mm: held to its end, as the session holds it), which
//                    the scene without a lens refuses (E143: 7 to 400 mm, the control), and refuse 2001 mm as the session
//                    does; a mounted lens takes both; the zoom lever (zoom_drive) is refused with the session's own
//                    reason on a built-in lens, on the 12-40, which has no motor, and without a lens, and taken on the
//                    12-50; its stop (0) is taken everywhere; the scene starts again after a restart
//   node emu/test/test_scenetokens.mjs
import { spawn } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname, J = JSON.stringify;
const OWN_KEYS = /zoom_drive: a built-in lens zooms by the camera's own keys, zoom_up and afon$/, FREE = /a number from 7 to 400$/, MOUNTED = /a number from 1 to 2000$/;
const BUILTIN = [[['scene:focal_mm=5'], null], [['scene:focal_mm=500'], null], [['scene:focal_mm=2001'], MOUNTED], [['scene:focal_mm=5', 'restart', 'scene:focal_mm=4.5,aperture=2'], null],
  [['scene:zoom_drive=1'], OWN_KEYS], [['scene:zoom_drive=0'], null]];
const CASES = [
  ['E145', '', BUILTIN], ['E129', '', BUILTIN], ['E132', '', BUILTIN],
  ['E143', '', [[['scene:focal_mm=5'], FREE], [['scene:focal_mm=500'], FREE], [['scene:zoom_drive=-1'], /zoom_drive: no lens asked for$/], [['scene:zoom_drive=0'], null]]],
  ['E143', 'olympus-12-40-2.8', [[['scene:focal_mm=5'], null], [['scene:zoom_drive=1'], /zoom_drive: the .*12-40mm.* is no power zoom$/]]],
  ['E143', 'olympus-12-50-3.5-6.3', [[['scene:focal_mm=500'], null], [['scene:zoom_drive=1'], null], [['scene:zoom_drive=1', 'restart', 'scene:zoom_drive=-1,focal_mm=20'], null], [['scene:zoom_drive=2'], /zoom_drive 2: 1 \(tele\)/]]],
];

const child = (model, lens, lists) => new Promise((done) => {
  const c = spawn(process.execPath, [SELF, '--lists', J(lists)], { env: { ...process.env, OM_EMU_MODEL: model, OM_EMU_LENS_MODEL: lens } });
  let out = '', err = '';
  c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; });
  c.on('close', (code) => { try { done(JSON.parse(out)); } catch { done(lists.map(() => `the process ended with ${code}: ${(out + err).slice(-400)}`)); } });
});

export async function sceneTokenUnits() {
  const bad = [];
  let checks = 0;
  await Promise.all(CASES.map(async ([model, lens, rows]) => {
    const got = await child(model, lens, rows.map(([tokens]) => tokens));
    rows.forEach(([tokens, want], k) => {
      checks++;
      const g = got[k], ok = want === null ? /^--cpu-faults nope/.test(g) : g.startsWith(`${tokens.at(-1)}: scene: `) && want.test(g);
      if (!ok) bad.push(`${model}${lens ? ` with ${lens}` : ''}: ${tokens.join(' ')}: ${g}, want it ${want === null ? 'taken' : `refused, ${want}`}`);
    });
  }));
  return { bad, checks };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv[2] === '--lists') {
    const { openSession, TokenError } = await import('../host/session.mjs');
    const out = [];
    for (const tokens of JSON.parse(process.argv[3])) {
      try { (await openSession({ tokens, cpuFaults: 'nope', nvram: 'off', say: () => {} })).close(); out.push('a session opened'); } catch (e) { out.push(e instanceof TokenError ? e.message : `not a usage error: ${e.message}`); }
    }
    process.stdout.write(J(out));
    process.exit(0);
  }
  const t = await sceneTokenUnits();
  console.log(`the scene tokens before the boot: ${t.checks - t.bad.length}/${t.checks}`);
  t.bad.forEach((x) => console.log('  ', x));
  process.exit(t.bad.length ? 1 : 0);
}
