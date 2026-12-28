// PREVIEW, the button function that closes the lens's aperture while it is held (function 106), and AFL, AF-ON's
// (69; docs/hle-gaps/4.7.md 4.7.70): the lens's aperture (src/lab/lensmcu.mjs stopTo) and the live view's blur,
// which follows it (src/lab/play.mjs aperture_follow, S-SCENE):
//   previewUnits    (firmware-free, in test-pure.mjs) the lens's drives: 0xd1 with the plan's Av closes it, held at
//                   its narrowest, with the widest or bit 15 set, or 0xd7, it is open; the state frame gives the
//                   aperture, no wider than the lens's widest where the ring is turned to; a scene drawn with the
//                   aperture open: its blur the open lens's, its exposure the plan's
//   previewSession  (the process's model: E143, E146, E147) on the chart, the focus in front of it: the live view
//                   is drawn wide open; the button down stops the lens down to the plan's Av and the frame changes;
//                   up, the frame before is back; a picture is taken at the plan's aperture; a movie recorded where
//                   the body stands for stills is drawn at it, in the live view and in its file, as with the dial at
//                   the movie position. The button is front2, whose default is PREVIEW,
//                   and on E147, which has none, the +/- button with its setting for stills at 106. Control: the
//                   mutant preview-ignored draws one frame throughout
//   aflSession      (the same bodies) on the chart, out of focus: AF-ON down, whose AF TAKE_FOCUS's LOCK_START
//                   runs, brings the scene into focus and the frame changes; it stays so at the button up. Control:
//                   the mutant no-aflfocus, where the AF ends in focus and the scene stays blurred
//   node emu/test/test_preview.mjs [--units]           (OM_EMU_MODEL=E146, E147)
import * as SC from '../src/lab/scene.mjs';
import { LensMcu } from '../src/lab/lensmcu.mjs';
import { apertures, fnumberOf, lensOf } from '../src/lab/lenses.mjs';

const BODIES = new Set(['E143', 'E146', 'E147']), PREVIEW = 106, REC_MOVIE = 44, EXP_SID = 47;
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

export function previewUnits() {
  const t = tester(), { ok } = t, m = new LensMcu(), [wide, narrow] = apertures(m.lens, 0);
  const drive = (code, v, cls = 0xb1) => m.frame({ cls, code, p1: v & 0xff, p2: v >> 8, mode: 0, tx: [] });
  const state = () => { const b = m.frame({ cls: 0xc1, code: 0x80, p1: 0, p2: 6, mode: 0, tx: [] }); return b[8] | b[9] << 8; };
  const got = (code, v, cls) => { drive(code, v, cls); return [m.apact(), state()].join(); };
  ok([m.apact(), state()].join() === `${wide},${wide}`, `the lens starts wide open: ${m.apact()}`);
  ok(got(0xd1, 1276) === '1276,1276' && Math.abs(m.fnumber() - 5.6263) < 1e-3, `closed to Av 1276: ${m.apact()} F${m.fnumber()}`);
  ok(got(0xd2, 900) === '1276,1276', `another code leaves it: ${m.apact()}`);
  ok(got(0xd7, 0) === `${wide},${wide}`, `0xd7 opens it: ${m.apact()}`);
  ok(got(0xd1, 5000, 0xb0) === `${narrow},${narrow}` && got(0xd1, wide | 0x8000) === `${wide},${wide}` && got(0xd1, wide - 50) === `${wide},${wide}`, `held to its range, bit 15 opens it: ${m.apact()}`);
  // the 12-50 (F3.5 to F6.3) closed to F5.6 at 12 mm, then the ring at 50 mm and back
  const z = new LensMcu(lensOf('olympus-12-50-3.5-6.3')), avs = [];
  const ring = (mm) => { z.setFocal(mm); const b = z.frame({ cls: 0xc1, code: 0x80, p1: 0, p2: 6, mode: 0, tx: [] }); avs.push(z.apact(), b[8] | b[9] << 8); };
  z.setFocal(12); z.frame({ cls: 0xb1, code: 0xd1, p1: 1276 & 0xff, p2: 1276 >> 8, mode: 0, tx: [] });
  ring(12); ring(50);
  const far = apertures(z.lens, z.zoom)[0];
  ring(12);
  ok(far > 1276 && avs.join() === [1276, 1276, far, far, 1276, 1276].join(), `closed at 12 mm, then at 50 mm no wider than its widest, ${far}: ${avs}`);
  const sc = SC.applySceneChange(SC.defaultScene(), { preset: 'chart', focus_m: 0.8 }), plan = { shutter_s: 1 / 250, aperture: 8, iso: 200 };
  const at = (camera) => { sc.exposure.camera = camera; SC.touchScene(sc); return { coc: SC.sceneReport(sc).layers[0].coc_mm, exp: SC.exposureOf(sc), frame: SC.renderFrame(sc, 640, 480, 0, 1), key: SC.sceneKey(sc) }; };
  const shut = at(plan), open = at({ ...plan, open: 2 }), same = at({ ...plan, open: 8 });
  const bytes = (f) => f[2].map((r) => r.join()).join();
  ok(Math.abs(open.coc / shut.coc - 4) < 0.01 && open.exp.exposure === shut.exp.exposure && open.exp.aperture === 8 && open.key !== shut.key, `F2 open under a plan of F8: the blur 4 times, the exposure the plan's: ${open.coc} ${shut.coc} F${open.exp.aperture}`);
  ok(bytes(open.frame) !== bytes(shut.frame) && bytes(same.frame) === bytes(shut.frame), 'the frame drawn with the aperture open is another, at the plan\'s f-number the same');
  return t;
}

async function open(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', debug_api: true, ...(mutant && { x_mutant: mutant }) }, env);
  pl.open_session();
  const s = pl.session;
  const input = (x) => { pl.submit(x); pl.tick(); }, wait = (ms) => input({ type: 'token', token: `WAIT:${ms}` });
  const key = (k, action, ms) => { input({ type: 'key', id: k, action }); wait(ms); };
  return { pl, s, MODEL, input, wait, key };
}
async function run(mutant = null) {
  const { pl, s, MODEL, input, wait, key } = await open(mutant), mcu = s.lens.mcu, id = MODEL === 'E147' ? 'exp' : 'front2';
  const shot = () => ({ av: mcu.apact(), open: s.scene.exposure.camera?.open ?? null, frame: s.lab.img?.sha256 ?? null, plan: s.camapp.plan.av, log: s.lens.log.filter(([k]) => k === 'aperture').length });
  if (id === 'exp') s.set(EXP_SID, PREVIEW);
  input({ type: 'scene', change: { liveview: true, preset: 'chart', focus_m: 0.8 } });
  wait(1500);
  const r = { wide: apertures(mcu.lens, mcu.zoom)[0], before: shot() };
  key(id, 'down', 600); r.held = shot();
  key(id, 'up', 600); r.after = shot();
  key('s2', 'down', 150); key('s2', 'up', 1500);
  r.taken = s.scene.captures.at(-1)?.aperture ?? null;
  if (id !== 'exp') {                                          // (REC's function at P; the setting's step redraws the GUI)
    const S = s.constructor, hooks = S.SET_HOOKS;
    S.SET_HOOKS = 1000000;
    try { s.step(`SET:${(await import('../host/setnames.mjs')).settingNames(MODEL).id('MODE_CUSTOM_SW_2')}=${REC_MOVIE}`); } finally { S.SET_HOOKS = hooks; }
  }
  const names = s.status().mode_dial_positions.map((p) => p.name), dial = (to) => { s.switch_input('mode_dial', names.indexOf(to)); s.camapp.pump(); wait(1000); };
  if (names.includes('MOVIE')) { dial('MOVIE'); r.movie = shot(); dial('P'); }
  // a movie by REC at P, which E147's REC records by itself and the others' with that setting after a turn of the dial
  // (4.3.50): the live view and the file's picture while it records, and the live view after it
  key('rec', 'down', 100); key('rec', 'up', 1500);
  const taken = s.camapp.movfile?.view?.scene.exposure.camera;
  r.rec = { ...shot(), at: names[s.mode_index], file: taken && { aperture: taken.aperture, open: taken.open ?? null } };
  key('rec', 'down', 100); key('rec', 'up', 3000); r.recEnd = { ...shot(), files: s.camapp.movfiles };
  pl.close_session();
  return r;
}

async function afl(mutant = null) {
  const { pl, s, input, wait, key } = await open(mutant), r = [];
  const at = () => r.push({ focus: s.scene.lens.focus_m, af: s.scene.af, frame: s.lab.img?.sha256 ?? null, afs: s.camapp.af_results });
  input({ type: 'scene', change: { liveview: true, preset: 'chart', focus_m: 0.8 } });
  wait(1500); at();
  key('afon', 'down', 800); at();
  key('afon', 'up', 400); at();
  pl.close_session();
  return r;
}

export async function aflSession() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES.has(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...BODIES].join(', ')})`); return t; }
  const [before, held, up] = await afl();
  ok(before.focus === 0.8 && before.afs === 0 && held.afs === 1 && held.focus === 3 && held.af === 'ok' && held.frame !== before.frame, `${MODEL}: AF-ON held: an AF, the scene in focus: ${J([before, held])}`);
  ok(up.focus === 3 && up.frame === held.frame && up.afs === 1, `${MODEL}: AF-ON up: it stays: ${J(up)}`);
  const c = await afl('no-aflfocus');
  ok(c[1].afs === 1 && c[1].focus === 0.8 && c[1].frame === c[0].frame && c[0].frame === before.frame, `${MODEL}: control no-aflfocus: the AF alone: ${J(c)}`);
  return t;
}

export async function previewSession() {
  const t = tester(), { ok } = t, J = JSON.stringify;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES.has(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...BODIES].join(', ')})`); return t; }
  const n = await run(), { before, held, after } = n, F = fnumberOf;
  ok(before.av === n.wide && before.open === F(n.wide) && before.plan > n.wide && before.frame, `${MODEL}: the live view wide open: ${J(before)}`);
  ok(held.av === before.plan && held.open === F(before.plan) && held.frame !== before.frame && held.log === 1, `${MODEL}: PREVIEW held: the lens at the plan's Av, another frame: ${J(held)}`);
  ok(after.av === n.wide && after.open === before.open && after.frame === before.frame && after.log === 2, `${MODEL}: released: open, the frame before: ${J(after)}`);
  ok(Math.abs(n.taken - F(before.plan)) < 1e-9, `${MODEL}: the picture at the plan's aperture: ${n.taken}`);
  ok(n.rec.at !== 'MOVIE' && n.rec.open === null && n.rec.file?.open === null && Math.abs(n.rec.file.aperture - F(n.rec.plan)) < 1e-9 && n.recEnd.files === 1 && n.recEnd.open === before.open, `${MODEL}: a movie recorded beside the movie position: the live view and the file at the plan's aperture, open again after it: ${J([n.rec, n.recEnd])}`);
  if (MODEL !== 'E147') ok(n.movie && n.movie.open === null && n.movie.av === n.wide, `${MODEL}: the movie position: the plan's aperture draws it: ${J(n.movie)}`);
  const c = await run('preview-ignored');
  ok(c.held.av === c.before.plan && c.held.log === 1 && c.before.open === null && c.held.open === null && c.held.frame === c.before.frame, `${MODEL}: control preview-ignored: one frame, the plan's aperture's: ${J([c.before, c.held])}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [name, f] of [['PREVIEW, units', previewUnits], ...(process.argv.includes('--units') ? [] : [['PREVIEW, session', previewSession], ['AFL, session', aflSession]])]) {
    const r = await f();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
