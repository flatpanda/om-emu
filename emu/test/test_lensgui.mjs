// The camera's own screens with a lens asked for (src/lab/lenses.mjs, OM_EMU_LENS_MODEL) against the same walk with no
// lens asked for (docs/hle-gaps/4.4.md 4.4.12), on E118 and E143 (both the native lens, S-LENSMCU):
//   the walk     at EV 8: MENU, DOWN, MENU, the zoom to the lens's wide end, its tele end and back, OK (the Super
//                Control Panel), MENU, PLAY, PLAY, four positions of the mode dial and, on E143, the EVF and back to
//                the monitor
//                (E118's switch to the EVF stops after a mode change, lens or not). After each step the GUI's state,
//                the display and the composed frame's pixels
//   checks       - every lens: the same GUI states and displays as without one, no error
//                - the menu and playback screens the same to the pixel
//                - the shooting screen and the panel the same outside the texts a lens changes (BOXES: the focal
//                  length, the shutter time, the aperture and the ISO); a prime's three zoom steps apart, where nothing
//                  zooms and the screen's icons stay as they were
//                - the zoom to the tele end changes the screen, and back at the wide end it is the first frame again
//                - the 12-40 asked for by name: every frame that of no lens asked for (the lab's default lens is the
//                  12-40)
//   none         with no lens asked for: the scene has no mount, its focal length and aperture are free (150 mm,
//                f/1.4), the session has no lens_mount, and the record's name is the lab's from before the catalogue
//   node emu/test/test_lensgui.mjs [E118|E143 ...]          (each walk in a process of its own; bin/test.mjs runs both)
//   node emu/test/test_lensgui.mjs --walk LENS|none         one walk on OM_EMU_MODEL, its JSON
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';

const J = JSON.stringify, SELF = new URL(import.meta.url).pathname;
export const LENSGUI_MODELS = ['E118', 'E143'];
const WALKS = ['none', 'olympus-12-40-2.8', 'olympus-12-50-3.5-6.3', 'olympus-45-1.8', 'olympus-150-600-5-6.3'];
// the texts a lens changes, [x0, y0, x1, y1] by body and frame size
const BOXES = {
  'E118 720x480': [[536, 18, 580, 44], [18, 221, 69, 245], [158, 430, 309, 466]],
  'E143 900x600': [[126, 499, 244, 594], [320, 553, 379, 592], [749, 551, 889, 594], [260, 131, 411, 198], [530, 131, 619, 198], [746, 131, 881, 198]],
  'E143 1600x1200': [[263, 1141, 388, 1199], [466, 1141, 542, 1198], [1008, 1141, 1136, 1198]],
};
const SCREENS = { menu: /^(menu|down|menu 2)$/, play: /^play$/ };

// one walk: the steps and, with keep, their pixels
export async function walk(lens, keep = false) {
  if (lens === 'none') delete process.env.OM_EMU_LENS_MODEL; else process.env.OM_EMU_LENS_MODEL = lens;
  const { loadImage, loadBlock, loadNand, createHash: labHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const { LENSES } = await import('../src/lab/lenses.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash: labHash, wallClock: () => performance.now() / 1000 });
  const r = { lens, steps: [] }, sha = (px) => createHash('sha256').update(px).digest('hex').slice(0, 16);
  let what = 'open';
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, zoom = LENSES[lens === 'none' ? 'olympus-12-40-2.8' : lens].zoom;
    r.native = s.lens !== null;
    r.mount = s.lens_mount?.key ?? null;
    r.record = s.camapp.lens_spec().record;
    const idle = (ms) => { s.camapp.pump(); s.idle_slice(lab.lab_time() + ms * 1e6); };
    const mark = () => {
      const p = s.camapp.expose(), [w, h, px] = s.frame(), out = Uint32Array.from(px), text = Uint32Array.from(px);
      for (const [x0, y0, x1, y1] of BOXES[`${MODEL} ${w}x${h}`] ?? []) for (let y = y0; y <= y1; y++) out.fill(0, y * w + x0, y * w + x1 + 1);
      r.steps.push({ what, state: lab.state(), device: s.device, size: `${w}x${h}`, plan: [p.tv, p.av, p.sv], focal: s.camapp.lens_focal(), all: sha(text), outside: sha(out), ...(keep ? { px: text, w } : {}) });
    };
    const step = (name, act, ms) => { what = name; act(); idle(ms); mark(); };
    const key = (name, k) => step(name, () => { s.key(k, 'down'); idle(100); s.key(k, 'up'); }, 1000);
    // (the camera shows the focal length for a while after a zoom, longer on E118: there until 3 s change nothing)
    const settled = () => {
      if (MODEL !== 'E118') return;
      for (let i = 0, n = 0, last = null; i < 12; i++) { const now = sha(Uint32Array.from(s.frame()[2])); n = now === last ? n + 1 : 0; if (n === 3) return; last = now; idle(1000); }
      throw new Error('the shooting screen does not settle in 12 s after a zoom');
    };
    const focal = (name, focal_mm) => step(name, () => { s.scene_input({ focal_mm }); s.camapp.expose(); settled(); }, 500);
    idle(1500);
    // (at the tele end first, so that the step to the wide end moves a zoom; the plan after an input, as the player's)
    s.scene_input({ ev: 8, focal_mm: zoom.at(-1) }); s.camapp.expose(); idle(500);
    key('menu', 'menu'); key('down', 'down'); key('shooting', 'menu');
    focal('wide', zoom[0]); focal('tele', zoom.at(-1)); focal('wide again', zoom[0]);
    key('panel', 'ok'); key('menu 2', 'menu'); key('play', 'play'); key('shooting 2', 'play');
    for (const m of [5, 6, 7, 8]) step(`mode dial ${m}`, () => s.switch_input('mode_dial', m), 1200);
    if (MODEL === 'E143') { step('evf', () => s.display_input('eye', 1), 800); step('tft', () => s.display_input('eye', 0), 800); }
    if (lens === 'none') {
      s.scene_input({ focal_mm: 150, aperture: 1.4 });
      r.free = [s.scene.lens.focal_mm, s.scene.lens.aperture, Object.hasOwn(s.scene.lens, 'mount'), s.lens_mount !== null];
    }
  } catch (e) { r.error = `${what}: ${e.message.slice(0, 300)}`; }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

const child = (model, lens) => new Promise((resolve) => {
  const env = { ...process.env, OM_EMU_MODEL: model };
  delete env.OM_EMU_LENS_MODEL;
  const p = spawn(process.execPath, [SELF, '--walk', lens], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let o = '', e = '';
  p.stdout.on('data', (d) => { o += d; }); p.stderr.on('data', (d) => { e += d; });
  p.on('close', () => { try { resolve(JSON.parse(o)); } catch { resolve({ lens, steps: [], error: (e || o).slice(-300) }); } });
});

export async function lensguiSession(model) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${model}: ${what}`); };
  const [none, ...lenses] = await Promise.all(WALKS.map((l) => child(model, l)));
  ok(!none.error && none.steps.length === (model === 'E143' ? 16 : 14) && none.native, `no lens asked for: the walk runs: ${none.error ?? J([none.steps.length, none.native])}`);
  ok(none.mount === null && J(none.free) === J([150, 1.4, false, false]) && none.record === '12-40mm F2.8 PRO', `no lens asked for: no mount, 150 mm and f/1.4 free, the lab's record name: ${J([none.mount, none.free, none.record])}`);
  for (const r of lenses) {
    const at = (w) => r.steps.find((x) => x.what === w), rows = none.steps.map((a, i) => [a, r.steps[i]]);
    const diff = (f) => rows.filter(([a, b]) => !b || f(a, b)).map(([a]) => a.what);
    ok(!r.error && r.mount === r.lens, `${r.lens}: mounted, the walk runs: ${r.error ?? r.mount}`);
    const moved = diff((a, b) => a.state !== b.state || a.device !== b.device || a.size !== b.size);
    ok(!moved.length, `${r.lens}: the GUI's states and displays as with no lens asked for: ${J(moved)}`);
    const menus = diff((a, b) => (SCREENS.menu.test(a.what) || SCREENS.play.test(a.what)) && a.all !== b.all);
    ok(!menus.length, `${r.lens}: the menu and playback screens the same to the pixel: ${J(menus)}`);
    if (r.lens === 'olympus-12-40-2.8') {
      const d = diff((a, b) => a.all !== b.all || J(a.plan) !== J(b.plan));
      ok(!d.length, `the 12-40 by name: every frame and plan that of no lens asked for: ${J(d)}`);
      continue;
    }
    const prime = r.lens === 'olympus-45-1.8';
    const outside = diff((a, b) => a.outside !== b.outside && !(prime && /^(wide|tele)/.test(a.what)));
    ok(!outside.length, `${r.lens}: nothing changes outside the focal length and exposure texts: ${J(outside)}`);
    ok(at('wide')?.all !== none.steps.find((x) => x.what === 'wide')?.all, `${r.lens}: the shooting screen shows the lens`);
    ok(at('wide') && (at('tele')?.all === at('wide').all) === prime && at('wide again')?.all === at('wide').all && J(at('wide again').plan) === J(at('wide').plan),
      `${r.lens}: the tele end ${prime ? 'is the wide end' : 'changes the screen'}, and back at the wide end the first frame and plan: ${J(['wide', 'tele', 'wide again'].map((w) => [at(w)?.focal, at(w)?.plan, at(w)?.all]))}`);
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--walk') { console.log(J(await walk(argv[1]))); process.exit(0); }
  let n = 0;
  for (const m of argv.length ? argv : LENSGUI_MODELS) {
    const u = await lensguiSession(m);
    console.log(`the camera's screens with a lens asked for, ${m}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
