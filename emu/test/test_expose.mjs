// The 12-40 on the mount (S-LENS, src/lab/camapp.mjs; on E143 natively, src/lab/lens.mjs with S-LENSMCU) and
// S-EXPOSE, the camera's own exposure plan
//   exposeSessions  one session: the lens driver's derived focal lengths (35 mm equivalents) are the 12-40's; the plan
//                   the application gets at its start keeps Tv + Av - Sv = BV for the default scene (EV 12); a brighter
//                   S-SCENE scene gives a shorter shutter time or a smaller aperture, a darker one a longer time or a
//                   higher ISO; the live view's exposure in auto is the plan's; the aperture never opens past F2.8
//   exposeSetSession  the plan while a setting is being made (docs/hle-gaps/4.2.md 4.2.13), on the body of OM_EMU_MODEL
//                   (bin/test.mjs runs E143, E146, E147, E144 and E118, each in a process of its own): on the setting
//                   screen of +/- (ID_ST_SETVAL) six detents move the plan by 2 EV and the live view's frame with it, on
//                   the ISO's screen the ISO; closing the screen changes neither. The lab makes no plan of its own
//                   there (take_expose_calculate from the lab, counted) but where the scene's brightness changes, and
//                   none in the menu. On E143 a held arrow key moves both between inputs. Control: the mutant
//                   no-exposeset leaves plan and frame until the screen closes
//   exposeResultSession  S-EXPOSE's AE result through the firmware's own writer (docs/hle-gaps/4.3.md 4.3.88), on the
//                   body of OM_EMU_MODEL (the same five): a record with another value in each field, given to the writer
//                   the lab calls, reads back from its eleven objects as given; after a plan the seven BVs are the
//                   scene's, the limit 0 and no face. Control: the mutant no-aewriter, the lab's three property writes
//                   until 2026-12-24, leaves the other four BVs as the start did and makes the same plans at each EV
//                   A scene with meter=frame is taken on each
//   exposeMeterSession  S-METER (the same section), on E143, E146 or E147 (OM_EMU_MODEL): the firmware's metering job on
//                   a scene, the metering mode chosen in the camera's menu (Camera menu 1, page 5: ESP, centre-weighted,
//                   spot), each checked by the object the plan reads. A window 2 EV above the scene's level in a wall
//                   2 EV below it gives a plan of its own to each mode, the spot's 2 EV above; the plan follows the mode
//                   as the menu closes. A grey card gives the plan S-EXPOSE's one BV gives, at EV 6, 12 and 16, but in
//                   ESP at EV 16, where the firmware's ESP takes a quarter off what lies above BV 9 (E143 0x50558c0b,
//                   D). Control: with the scene's meter back at ev the three modes plan the window alike
//   exposeMeterOldSession  S-METER on a body with the older metering job (OM_EMU_MODEL; fact ae_meter_old,
//                   docs/model-survey.md 201; bin/test.mjs runs one or two bodies of each of its forms). A grey card at
//                   EV 5, 7 and 9 gives a record within 8 of BV 0, 512 and 1024 in the spot, ESP, the centre-weighted
//                   average and the average, and the plan of meter=ev; at EV 16 ESP a quarter less above BV 9. In the
//                   window the spot is above the centre-weighted BV and that above the average, and the plan takes the
//                   BV of the camera's metering mode. A black and a very bright frame give the job's own limits, std -
//                   921 (E145 - 1280, E129 and E132 - 1049) and std + 691 (reached at the TGs' target). The job's
//                   statics are as before after each call. Controls: a frame twice as bright gives 256 more in each BV
//                   (so the BVs are read from the frame), and with the scene's meter back at ev the window plans as its
//                   level
//   exposeMovieSession  S-METER in a movie (4.3.95), on E143, E146 or E147: 14 rows of the frame's middle over the 18 of
//                   the firmware's BV table, an even scene and one with a bright top row, at the movie position and
//                   while recording. Control: the mutant meter-stillgrid, the still's grid
//   exposeSpotSession   the spot's place (4.3.95), on the same bodies: the spot follows the AF target moved with
//                   the multi-selector (E147: the arrow keys), stays in the middle with its link off. Control: the mutant meter-centrespot
//   node emu/test/test_expose.mjs [--session | --settings | --result | --meter | --meter-old | --movie | --spot]
import zlib from 'node:zlib';

const CALC = 0x50597E82;      // take_expose_calculate (E143's; A() on another body)
const FOCAL = { wide: 0xA32D4BB0, tele: 0xA32D4BB4, now: 0xA32D4BB8 };

export async function exposeSessions() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab;
  s.idle_slice(lab.lab_time() + 1500e6);
  const fl = Object.fromEntries(Object.entries(FOCAL).map(([k, a]) => [k, lab.sim.u32(a)]));
  ok(fl.wide === 24 && fl.tele === 80 && fl.now === 50, `the lens: 35 mm focal lengths ${JSON.stringify(fl)}, want wide 24, tele 80, now 50 (25 mm)`);
  const p0 = s.camapp.plan;
  ok(p0 !== undefined && p0 !== null, 'S-EXPOSE: the application has a plan once it has started');
  const bal = (p) => p.tv + p.av - p.sv - p.bv;
  ok(p0 && p0.bv === 1792 && Math.abs(bal(p0)) <= 8 , `the default scene's plan keeps Tv + Av - Sv = BV: ${JSON.stringify(p0)}`);
  const plans = {};
  for (const ev of [16, 12, 6]) {
    pl.apply({ type: 'scene', change: { ev, liveview: true }, t_wall: pl.wall(), seq: ev });
    plans[ev] = { ...s.camapp.plan };
  }
  ok(plans[16].bv === 2816 && plans[6].bv === 256, `BV follows the scene's EV: ${plans[16].bv}, ${plans[6].bv}`);
  ok(plans[16].tv + plans[16].av > plans[12].tv + plans[12].av, `brighter: a shorter time or a smaller aperture: ${JSON.stringify([plans[16], plans[12]])}`);
  ok(plans[6].tv < plans[12].tv || plans[6].sv > plans[12].sv, `darker: a longer time or a higher ISO: ${JSON.stringify([plans[6], plans[12]])}`);
  ok(Object.values(plans).every((p) => p.av >= 761), `the aperture never opens past the lens's F2.8: ${Object.values(plans).map((p) => p.av)}`);
  const e = SC.exposureOf(s.scene), p = s.camapp.plan;
  ok(Math.abs(e.shutter_s - p.shutter_s) < 1e-9 && Math.abs(e.aperture - p.aperture) < 1e-9 && Math.abs(e.iso - p.iso) < 1e-9,
    `S-SCENE's auto exposure is the camera's plan: ${JSON.stringify(e)} vs ${JSON.stringify(p)}`);
  return { checks, bad };
}

// each body's way to a setting screen: the key that opens it, the dial that sets it, the key that closes it
const EV = { open: 'exp', dial: 'main', close: 'exp', state: 'SS_REC/ID_ST_SETVAL', ev: 2 };
const SCREENS = {
  E143: [EV, { open: 'iso', dial: 'main', close: 'iso', state: 'SS_MENU_LV/ID_ST_MUTE_CONTROL_2ND', ev: 0 }],
  E146: [EV, { open: 'iso', dial: 'main', close: 'iso', state: 'SS_MENU_LV/ID_ST_MUTE_CONTROL_2ND', ev: 0 }],
  E147: [EV], E144: [EV],                          // (no ISO key in their UI_IN tables)
  // E118: the sub dial opens the ISO's screen itself and sets it; its +/- (Fn2) opens the tone curve
  E118: [{ dial: 'sub', detents: 3, close: 'ok', state: 'SS_REC/ID_ST_SETVAL', ev: 0 }],
};
async function settings(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp;
  let seq = 0, runs = 0;
  const calls = lab.call.bind(lab), { A } = await import('../src/fw/model.mjs');
  lab.call = (f, ...rest) => { if (f === A(CALC)) runs++; return calls(f, ...rest); };       // the lab's own runs
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const now = () => { s.frame('boundary'); return { state: lab.state_names.get(lab.state()), plan: [cam.plan.tv, cam.plan.av, cam.plan.sv], picture: lab.img.sha256, runs }; };
  const input = (inp, ms) => { runs = 0; pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); const r = runs; idle(ms); return { ...now(), runs: r }; };
  const key = (id) => { input({ type: 'key', id, action: 'down' }, 150); return input({ type: 'key', id, action: 'up' }, 600); };
  idle(3000);
  input({ type: 'scene', change: { liveview: true, preset: 'chart' } }, 300);
  const out = { MODEL, screens: [] };
  for (const sc of SCREENS[MODEL] ?? []) {
    const start = now();
    if (sc.open) key(sc.open);
    const open = now(), set = input({ type: 'dial', id: sc.dial, detents: sc.detents ?? 6 }, 600), closed = key(sc.close);
    out.screens.push({ want: sc, start, open, set, closed });
  }
  if (MODEL === 'E143') {
    key('exp');
    const at = now(), down = input({ type: 'key', id: 'left', action: 'down' }, 100);
    const held = [down, ...[0, 0, 0].map(() => { idle(200); return now(); })];
    const up = input({ type: 'key', id: 'left', action: 'up' }, 300);
    const ev = input({ type: 'scene', change: { ev: 9 } }, 100);
    key('exp');
    const menu = key('menu');
    out.held = { at, held, up, ev, menu };
  }
  pl.close_session();
  return out;
}

export async function exposeSetSession() {
  const bad = [];
  let checks = 0;
  const J = JSON.stringify, ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const r = await settings(undefined), c = await settings('no-exposeset'), who = r.MODEL;
  ok(r.screens.length > 0, `${who}: a body of the list (${Object.keys(SCREENS).join(', ')})`);
  const same = (a, b) => J(a.plan) === J(b.plan) && a.picture === b.picture;
  // the exposure's EV at ISO 100 less the ISO: what the picture's brightness follows (APEX x 256)
  const light = ({ plan: [tv, av, sv] }) => sv - tv - av;
  r.screens.forEach((x, i) => {
    const m = c.screens[i], name = `${who}, ${x.want.open ?? x.want.dial}`;
    ok(x.set.state === x.want.state && m.set.state === x.want.state, `${name}: the setting screen ${x.want.state}: ${J([x.set.state, m.set.state])}`);
    ok(x.want.open === undefined || same(x.start, x.open), `${name}: opening the screen changes neither the plan nor the picture: ${J([x.start, x.open])}`);
    ok(!same(x.set, x.open) && J(x.set.plan) !== J(x.open.plan) && x.set.picture !== x.open.picture, `${name}: the dial changes the plan and the picture on the screen: ${J([x.open, x.set])}`);
    ok(Math.abs(light(x.set) - light(x.open) - 256 * x.want.ev) <= 8, `${name}: the picture's exposure moves by ${x.want.ev} EV: ${(light(x.set) - light(x.open)) / 256}`);
    ok(x.set.runs === 0, `${name}: the plan is the firmware's own run's, the lab's ${x.set.runs}`);
    ok(same(x.set, x.closed), `${name}: closing the screen changes neither again: ${J([x.set, x.closed])}`);
    ok(same(m.open, m.set) && J(m.closed.plan) === J(x.closed.plan) && m.closed.picture !== m.set.picture,
      `${name}, the mutant no-exposeset: plan and picture stay until the screen closes: ${J([m.open, m.set, m.closed])}`);
  });
  if (r.held) {
    const { at, held, up, ev, menu } = r.held, tv = held.map((x) => x.plan[0] + x.plan[1]);
    ok(new Set([J(at.plan), ...held.map((x) => J(x.plan))]).size >= 3 && tv.every((v, i) => i === 0 || v >= tv[i - 1]) && tv.at(-1) > at.plan[0] + at.plan[1],
      `${who}: left held on the screen darkens the picture step by step between the inputs: ${J([at.plan, held.map((x) => x.plan)])}`);
    ok(ev.runs === 1 && Math.abs(light(ev) - light(up) - 768) <= 8, `${who}: a scene 3 EV darker on the screen: one plan of the lab's, 3 EV more exposure: ${J([up, ev])}`);
    ok(menu.state.startsWith('SS_MENU/') && menu.runs === 0, `${who}: no plan in the menu: ${J(menu)}`);
    const h = c.held;
    ok([...h.held, h.ev].every((x) => J(x.plan) === J(h.at.plan)), `${who}, the mutant no-exposeset: the plan stays with the key held and the scene changed: ${J([h.at.plan, h.held.map((x) => x.plan), h.ev.plan])}`);
  }
  return { checks, bad };
}

// The AE result's objects (E143's ids, the same on every body) by the record's fields
const OBJECT_GET = 0x500417DA, PROPERTY_SET = 0x5004188B, NO_FACE = 2560;
async function results(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, ON_LAB_MODEL, A } = await import('../src/fw/model.mjs');
  const { AE_RESULT_E143, AE_RESULT_IDS } = await import('../src/fw/facts-const.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, at = ON_LAB_MODEL ? AE_RESULT_E143 : FACTS[MODEL].ae_result;
  s.idle_slice(lab.lab_time() + 1500e6);
  const s16 = (v) => v << 16 >> 16;
  const read = () => Object.fromEntries(Object.entries(AE_RESULT_IDS).map(([k, id]) => [k, s16(lab.call(A(OBJECT_GET), { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0)]));
  const out = { MODEL, evs: [], refused: null };
  let seq = 0;
  for (const ev of [12, 16, 6, -4, 20]) {
    pl.apply({ type: 'scene', change: { ev }, t_wall: pl.wall(), seq: ++seq });
    out.evs.push({ ev, plan: [cam.plan.tv, cam.plan.av, cam.plan.sv, cam.plan.bv], objects: read() });
  }
  if (!mutant) {
    // each field another value: the BVs negative ones too, the faces a byte
    out.given = Object.fromEntries(Object.keys(AE_RESULT_IDS).map((k, i) => [k, k === 'faces' ? 5 : (i % 2 ? -1 : 1) * (300 + 111 * i)]));
    const rec = new DataView(new ArrayBuffer(1024));
    for (const [k, v] of Object.entries(out.given)) if (k === 'faces') rec.setUint8(at[k], v); else rec.setInt16(at[k], v, true);
    cam.ae_write(lab.alloc(new Uint8Array(rec.buffer), 32));
    out.got = read();
    const before = cam.metered;
    pl.apply({ type: 'scene', change: { meter: 'frame' }, t_wall: pl.wall(), seq: ++seq });
    out.refused = pl.input_error ?? null;
    out.metered = cam.metered - before;
  }
  pl.close_session();
  return out;
}

export async function exposeResultSession() {
  const bad = [];
  let checks = 0;
  const J = JSON.stringify, ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const r = await results(undefined), c = await results('no-aewriter'), who = r.MODEL;
  ok(J(r.got) === J(r.given), `${who}: the writer's eleven objects read back as given: ${J(r.got)}, given ${J(r.given)}`);
  const BVS = ['spot', 'esp', 'esp_alone', 'centre', 'mean', 'inner', 'outer'], THREE = ['spot', 'esp', 'centre'];
  for (const [i, { ev, plan, objects: o }] of r.evs.entries()) {
    const bv = (ev - 5) * 256, m = c.evs[i];
    ok(BVS.every((k) => o[k] === bv) && o.limit === 0 && o.face_max === NO_FACE && o.face_min === -NO_FACE && o.faces === 0, `${who}, EV ${ev}: every BV ${bv}, no limit, no face: ${J(o)}`);
    ok(THREE.every((k) => m.objects[k] === bv) && BVS.filter((k) => !THREE.includes(k)).every((k) => m.objects[k] === 0), `${who}, EV ${ev}, the mutant no-aewriter: three BVs, the others as the start left them: ${J(m.objects)}`);
    ok(J(plan) === J(m.plan), `${who}, EV ${ev}: the plan is the one of the three writes: ${J(plan)}, ${J(m.plan)}`);
  }
  ok(r.refused === null && r.metered > 0, `${who}: meter=frame is taken: ${r.refused}, ${r.metered} frames metered`);
  return { checks, bad };
}

const METERING = 0x80A1, MODES = [['esp', 2, null], ['centre', 0, 'down'], ['spot', 1, 'down']];   // [the object's value, the key from the one before]
export async function exposeMeterSession() {
  const bad = [];
  let checks = 0;
  const J = JSON.stringify, ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { MenuWalk, screenTexts } = await import('../src/lab/menuwalk.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp;
  let seq = 0;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); idle(ms); };
  const press = (id) => { input({ type: 'key', id, action: 'down' }, 150); input({ type: 'key', id, action: 'up' }, 700); };
  const plan = () => [cam.plan.tv, cam.plan.av, cam.plan.sv, cam.plan.bv];
  const scene = (change) => { input({ type: 'scene', change }, 50); return plan(); };
  const mode = () => lab.call(A(OBJECT_GET), { d0: METERING, d1: 0, a0: 0 }, null, null, 2000000).d0;
  // the menu to its row Metering, `key` on the list of modes, OK and out
  const choose = (key) => {
    const page = () => { try { return screenTexts(lab.draw_log, s.frame('boundary')).some((t) => t.text === 'Metering'); } catch { return false; } };
    press('menu');
    if (!page()) input({ type: 'dial', id: 'sub', detents: -1 }, 900);
    for (let i = 0; i < 8 && !page(); i++) press('right');
    new MenuWalk({ press, frame: () => s.frame('boundary'), draws: () => lab.draw_log, steps: () => s.osd_steps() }).to([{ row: ['Metering'] }]);
    press(key); press('ok'); press('menu');
  };
  idle(2000);
  const level = Object.fromEntries([6, 12, 16].map((ev) => [ev, scene({ preset: 'grey', ev })])), got = {};
  ok(!pl.stand_ins_in_use().includes('S-METER'), `${MODEL}: no S-METER before a scene asks for it`);
  for (const [name, value, key] of MODES) {
    if (key) choose(key);
    const g = got[name] = { closed: plan(), grey: {} };
    ok(mode() === value, `${MODEL}, ${name}: the menu's choice is metering ${value}: ${mode()}`);
    g.ev = scene({ preset: 'window', ev: 12, meter: 'ev' });
    for (const ev of [6, 12, 16]) g.grey[ev] = scene({ preset: 'grey', ev, meter: 'frame' });
    g.window = scene({ preset: 'window', ev: 12 });
  }
  ok(pl.stand_ins_in_use().includes('S-METER'), `${MODEL}: S-METER among the stand-ins in use`);
  const bv = (p) => p[3], W = MODES.map(([n]) => got[n].window), all = J(MODES.map(([n]) => [n, got[n]]));
  ok(new Set(W.map((p) => J(p.slice(0, 3)))).size === 3, `${MODEL}: the window planned three ways, ESP, centre-weighted and spot: ${J(W)}`);
  ok(Math.abs(bv(got.spot.window) - 1792 - 512) <= 4, `${MODEL}: the spot, on the window, 2 EV above the scene's level: ${J(got.spot.window)}`);
  ok(['esp', 'centre'].every((n) => bv(got[n].window) > 1792 - 512 && bv(got[n].window) < bv(got.spot.window)), `${MODEL}: ESP and centre-weighted between the wall and the window: ${J(W)}`);
  ok(MODES.every(([n]) => J(got[n].ev) === J(level[12])), `${MODEL}, the control meter=ev: one plan of the window in each mode, the level's: ${J(MODES.map(([n]) => got[n].ev))}, ${J(level[12])}`);
  for (const [n] of MODES) for (const ev of [6, 12, 16]) {
    if (n === 'esp' && ev === 16) ok(bv(got.esp.grey[16]) === 2816 - (2816 - 2304) / 4, `${MODEL}: a grey card at EV 16 in ESP, a quarter off what is above 2304: ${J(got.esp.grey[16])}`);
    else ok(J(got[n].grey[ev]) === J(level[ev]), `${MODEL}, ${n}: a grey card at EV ${ev} plans as its level does: ${J(got[n].grey[ev])}, ${J(level[ev])}`);
  }
  // (as the menu closes the scene is still the window, metered by its frame)
  ok(J(got.centre.closed) === J(got.centre.window) && J(got.spot.closed) === J(got.spot.window), `${MODEL}: the plan follows the mode as the menu closes: ${all}`);
  pl.close_session();
  if (process.env.OM_EXPOSE_SHOW) console.log(`${MODEL}: ${all}`);
  return { checks, bad };
}

// the lower limit of a cell below the exposure's BV where it is not 921 (docs/model-survey.md 201: the job's
// `add imm,Dn` before the compare, D), and the upper one, the same on every body. A target of 644 or 161 leaves less than
// that to the sensor's full scale, where the lab cuts the light: 256 x log2 of 4095 / 644 is 683. OLD_CENTRE: the value
// the plan takes with the camera's metering at 0, on the TGs the inner zone's (X: E145, records with one value changed;
// E129 and E132, this test's window), elsewhere the centre-weighted average
const OLD_LOW = { E145: 1280, E129: 1049, E132: 1049 }, OLD_HIGH = 691, OLD_CENTRE = { E145: 'inner', E129: 'inner', E132: 'inner' };
export async function exposeMeterOldSession() {
  const bad = [];
  let checks = 0;
  const J = JSON.stringify, ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, cam = s.camapp, M = FACTS[MODEL].ae_meter_old, R = FACTS[MODEL].ae_result;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  let seq = 0;
  const input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); if (pl.input_error) throw new Error(`${MODEL}: ${J(inp)}: ${pl.input_error}`); idle(ms); };
  const BVS = ['spot', 'esp', 'esp_alone', 'centre', 'mean', 'inner', 'outer'], FOUR = ['spot', 'esp', 'centre', 'mean'];
  const s16 = (at) => { const b = lab.sim.read(at, 2); return (b[0] | b[1] << 8) << 16 >> 16; };
  const record = (at) => Object.fromEntries([...BVS, 'face_max', 'face_min'].map((k) => [k, s16(at + R[k])]));
  const statics = () => J([[M.kind, 8], [M.request, 16], [M.record, 236]].map(([at, n]) => [...lab.sim.read(at, n)]));
  let records = [];
  const write = cam.ae_write.bind(cam);
  cam.ae_write = (at) => { records.push(record(at)); return write(at); };
  const plan = () => [cam.plan.tv, cam.plan.av, cam.plan.sv, cam.plan.bv];
  const scene = (change) => { records = []; input({ type: 'scene', change }, 50); return { plan: plan(), first: records[0], last: records.at(-1) }; };
  const near = (r, keys, bv, by = 8) => r && keys.every((k) => Math.abs(r[k] - bv) <= by);
  idle(2000);
  // the prompt the TGs start with, answered as bin/modelcheck.mjs START_PROMPT does
  if (!cam.exposes()) for (const id of MODEL === 'E132' ? new Array(5).fill(['up', 'ok']).flat() : ['menu']) { input({ type: 'key', id, action: 'down' }, 150); input({ type: 'key', id, action: 'up' }, 1500); }
  ok(cam.exposes() && cam.can_meter(), `${MODEL}: on the shooting screen, with a metering job`);
  const level = Object.fromEntries([5, 7, 9, 12].map((ev) => [ev, scene({ preset: 'grey', ev }).plan]));
  ok(!pl.stand_ins_in_use().includes('S-METER'), `${MODEL}: no S-METER before a scene asks for it`);
  const kept = statics();
  for (const ev of [5, 7, 9]) {
    const g = scene({ preset: 'grey', ev, meter: 'frame' }), bv = (ev - 5) * 256;
    ok(near(g.first, FOUR, bv) && near(g.last, FOUR, bv) && near(g.last, BVS, bv), `${MODEL}, a grey card at EV ${ev}: each BV within 8 of ${bv}: ${J(g)}`);
    ok(g.last.face_max === NO_FACE && g.last.face_min === -NO_FACE, `${MODEL}, EV ${ev}: no face: ${J(g.last)}`);
    ok(g.plan.every((v, i) => Math.abs(v - level[ev][i]) <= 4), `${MODEL}, EV ${ev}: the plan of meter=ev: ${J(g.plan)}, ${J(level[ev])}`);
  }
  ok(pl.stand_ins_in_use().includes('S-METER'), `${MODEL}: S-METER among the stand-ins in use`);
  const bright = scene({ ev: 16 });
  ok(near(bright.first, ['spot', 'centre', 'mean'], 2816) && near(bright.first, ['esp'], 2816 - (2816 - 2304) / 4), `${MODEL}, EV 16: ESP takes a quarter off what is above 2304: ${J(bright.first)}`);
  // the window, in each mode the camera's object can name
  const w = scene({ preset: 'window', ev: 12 }).last, modes = {};
  ok(w.spot > w.centre && w.centre > w.mean && w.inner > w.outer, `${MODEL}, the window: the spot, the centre-weighted BV and the average in this order: ${J(w)}`);
  for (const [name, value] of MODES) {
    lab.call(A(PROPERTY_SET), { d0: METERING, d1: 0, a0: 0, a1: value }, null, null, 2000000);
    modes[name] = scene({ ev: 12 });
    const takes = name === 'centre' ? OLD_CENTRE[MODEL] ?? name : name;
    ok(Math.abs(modes[name].plan[3] - modes[name].last[takes]) <= 4, `${MODEL}, metering ${name}: the plan takes its BV: ${J(modes[name])}`);
  }
  ok(new Set(MODES.map(([n]) => modes[n].plan[3])).size === 3, `${MODEL}: three plans of the window: ${J(modes)}`);
  const ev = scene({ meter: 'ev' });
  ok(J(ev.plan) === J(level[12]), `${MODEL}, the control meter=ev: the window plans as its level: ${J(ev.plan)}, ${J(level[12])}`);
  // the job on flat frames: twice the light, and the two limits of a cell about the exposure's BV
  const flat = (l, std) => record(cam.meter_frame_old({ cells: new Array(324).fill(l), spot: l }, 512, std));
  const one = flat(1, 512), two = flat(2, 512), black = flat(2 ** -12, 512), white = flat(2 ** 4, 512), low = OLD_LOW[MODEL] ?? 921;
  const cut = 256 * Math.log2((M.linear ? 1023 : 4095) / M.target), high = Math.min(OLD_HIGH, Math.round(cut));
  ok(near(one, FOUR, 512, 2) && near(two, FOUR, 768, 2), `${MODEL}, the control: twice the light, 256 more: ${J(one)}, ${J(two)}`);
  ok(near(black, ['spot', 'centre', 'mean'], 512 - low, 0), `${MODEL}, black: the lower limit, ${512} - ${low}: ${J(black)}`);
  ok(near(white, ['spot', 'centre', 'mean'], 512 + high, M.linear ? 2 : 0), `${MODEL}, white: ${512} + ${high}, the upper limit or the light's cut below it: ${J(white)}`);
  ok(statics() === kept, `${MODEL}: the job's statics as before`);
  pl.close_session();
  if (process.env.OM_EXPOSE_SHOW) console.log(`${MODEL}: ${J({ w, modes, black, white })}`);
  return { checks, bad };
}

// S-METER in a movie (docs/hle-gaps/4.3.md 4.3.95), on E143, E146 or E147 (OM_EMU_MODEL): the grid is the row the
// firmware picks for the movie mode, 14 rows of the sensor's middle, which the job spreads over the BV table's 18. An
// even scene is metered to its BV in each of them, and one with a bright top row shows it in the table's rows 0 to 2,
// at the camera's movie position and while it records; back at P the still's 18 rows. Negative control:
// meter-stillgrid, the still's grid in a movie, has the bright row, below the still's top, in the rows 2 and 3. FIELD:
// the movie grid's field, by its row's numbers (X, E143 0x62ab2250: 18 x 14 cells of 272 x 200 pixels)
export async function exposeMovieSession() {
  const bad = [];
  let checks = 0;
  const J = JSON.stringify, ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  // the top row of the movie's grid 3 EV brighter than the rest: the pattern's Y is up from the middle, its width is
  // the frame's at the layer (17.4 mm of sensor at the scene's focal length)
  const FIELD = [272 * 18 / 5208, 200 * 14 / 3906];
  const run = async (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, cam = s.camapp, tables = [], grids = [];
    let seq = 0;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); idle(ms); if (pl.input_error) throw new Error(pl.input_error); };
    const frame = cam.meter_frame.bind(cam), grid = cam.meter_grid.bind(cam);
    cam.meter_grid = () => { const g = grid(); grids.push(g); return g; };
    // the job's record points at its table of BVs at +116: 18 rows of 18 halfwords
    cam.meter_frame = (...a) => { const at = frame(...a), d = new DataView(Uint8Array.from(lab.sim.read(lab.sim.u32(at + 116), 648)).buffer); tables.push(Array.from({ length: 324 }, (_, i) => d.getInt16(2 * i, true))); return at; };
    // still or movie: E147's switch, the others' mode dial
    const dial = (name) => input(MODEL === 'E147' ? { type: 'switch', id: 'still_movie', value: name === 'MOVIE' ? 1 : 2 }
      : { type: 'switch', id: 'mode_dial', value: s.status().mode_dial_positions.findIndex((p) => p.name === name) }, 1500);
    const rows = () => { const t = tables.at(-1); return Array.from({ length: 18 }, (_, r) => [...new Set(t.slice(18 * r, 18 * r + 18))]); };
    const meter = (pattern) => {
      SC.PATTERNS.meterrow = pattern;
      input({ type: 'scene', change: { preset: 'grey', ev: 12, meter: 'frame' } }, 50);
      s.scene.layers = [{ name: 'background', depth_m: 3, speed: 0, x_m: 0, pattern: 'meterrow' }];
      SC.touchScene(s.scene);
      input({ type: 'scene', change: { ev: 12, meter: 'frame' } }, 50);
      return { plan: cam.plan.bv, rows: rows(), grid: grids.at(-1) };
    };
    const even = (X, Y, o) => { o[0] = o[1] = o[2] = 0.18; o[3] = 1; };
    const top = (X, Y, o) => {
      const [w, h] = s.lv_frame(), height = 17.4 * 3 / s.scene.lens.focal_mm * h / w;
      const v = Y / height;
      o[0] = o[1] = o[2] = v < FIELD[1] / 2 && v > FIELD[1] / 2 * (1 - 2 / 14) ? 1.44 : 0.18; o[3] = 1;
    };
    const both = () => ({ even: meter(even), top: meter(top) });
    idle(2000);
    const got = { still: both() };
    dial('MOVIE');
    got.movie = both();
    if (!mutant) {
      const rec = (ms) => { input({ type: 'key', id: 'rec', action: 'down' }, 150); input({ type: 'key', id: 'rec', action: 'up' }, ms); return cam.recording !== null || cam.movframes?.stopped === null; };
      idle(1000);
      got.recording = [rec(1600)];
      got.rec = both();
      got.recording.push(rec(1500));
      dial('P');
      got.back = both();
    }
    delete SC.PATTERNS.meterrow;
    pl.close_session();
    return got;
  };
  const level = 1792, r = await run(), c = await run('meter-stillgrid'), flat = (m) => m.even.rows.every((x) => J(x) === J([level]));
  // which of the table's rows are above the scene's level, and by how much
  const above = (m) => m.top.rows.flatMap((x, i) => (x.some((v) => v > level + 100) ? [i] : []));
  ok(r.movie.even.grid.cols === 18 && r.movie.even.grid.rows === 14 && J(r.movie.even.grid.field) === J(FIELD), `${MODEL}: the movie's grid is 18 x 14 over ${J(FIELD)}: ${J(r.movie.even.grid)}`);
  ok(flat(r.movie) && r.movie.even.plan === level, `${MODEL}: an even scene in a movie: ${level} in each cell and the plan: ${r.movie.even.plan}, ${J(r.movie.even.rows)}`);
  ok(J(above(r.movie)) === '[0,1,2]' && J(r.movie.top.rows[0]) === J(r.movie.top.rows[2]) && r.movie.top.plan > level, `${MODEL}: a bright top row in the table's rows 0 to 2: ${J(r.movie.top)}`);
  ok(J(r.recording) === '[true,false]', `${MODEL}: REC starts a movie and ends it: ${J(r.recording)}`);
  // (a recording's plan stays as it was at REC, the bright row's: docs/hle-gaps/4.3.md 4.3.116; the light meter's job goes on)
  const cells = (m) => J([m.even.rows, m.even.grid, m.top.rows, m.top.grid]);
  ok(cells(r.rec) === cells(r.movie) && r.rec.even.plan === r.movie.top.plan && r.rec.top.plan === r.movie.top.plan, `${MODEL}: the same cells while it records, under the plan it began with: ${J(r.rec)}`);
  for (const k of ['still', 'back']) ok(r[k].even.grid.rows === 18 && flat(r[k]) && J(r[k]) === J(r.still), `${MODEL}, ${k}: a still's 18 rows: ${J(r[k])}`);
  ok(c.movie.even.grid.rows === 18 && J(above(c.movie)) === '[2,3]', `${MODEL}, the control meter-stillgrid: the still's grid shows it in its rows 2 and 3: ${J(above(c.movie))}`);
  if (process.env.OM_EXPOSE_SHOW) console.log(`${MODEL}: ${J(r)}\n control ${J(c)}`);
  return { checks, bad };
}

// The spot's place (docs/hle-gaps/4.3.md 4.3.95), on E143, E146 or E147 (OM_EMU_MODEL), in spot metering, before a
// scene whose upper right quarter is 2 EV brighter than the rest: with the AF target in the middle the spot sees a
// quarter of it; moved with its keys into the bright quarter, 2 EV above the scene's level, and into a dark
// one, the level. With the spot's link to the AF target off (its setting 0x9681 written by hand) it stays in the
// middle wherever the target is, and a place of the user interface (`user`, written by hand: on, x, y) goes before the
// target. Negative control: the mutant meter-centrespot, the middle's plan with the target in the bright quarter
export async function exposeSpotSession() {
  const bad = [];
  let checks = 0;
  const J = JSON.stringify, ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { AE_METER_E143 } = await import('../src/fw/facts-const.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, deflate: (b, l) => new Uint8Array(zlib.deflateSync(b, { level: l })),
    wallClock: () => performance.now() / 1000 };
  const V = (MODEL === 'E143' ? AE_METER_E143 : FACTS[MODEL].ae_meter).place, SPOT = 1, LINK = 0x9681, LEVEL = 1792;
  const run = async (mutant) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant ? { x_mutant: mutant } : {}) }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, cam = s.camapp;
    let seq = 0;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const input = (inp, ms) => { pl.apply({ ...inp, t_wall: pl.wall(), seq: ++seq }); idle(ms); if (pl.input_error) throw new Error(pl.input_error); };
    const press = (id, n = 1) => { for (let i = 0; i < n; i++) { input({ type: 'key', id, action: 'down' }, 150); input({ type: 'key', id, action: 'up' }, 500); } };
    // the multi-selector, or on E147, which has none, the arrow keys
    const target = (dir) => (MODEL === 'E147' ? dir : `js_${dir}`);
    const set = (id, v) => lab.call(A(0x5004188B), { d0: id, d1: 0, a0: 0, a1: v }, null, null, 2000000);
    // the scene sent again, the plan's BV and the place with it
    const plan = () => { input({ type: 'scene', change: { ev: 12 } }, 50); return { bv: cam.plan.bv, at: cam.meter_place() }; };
    SC.PATTERNS.meterquarter = (X, Y, o) => { o[0] = o[1] = o[2] = X > 0 && Y > 0 ? 0.72 : 0.18; o[3] = 1; };
    idle(2000);
    set(METERING, SPOT);
    input({ type: 'scene', change: { preset: 'grey', ev: 12, meter: 'frame' } }, 50);
    s.scene.layers = [{ name: 'background', depth_m: 3, speed: 0, x_m: 0, pattern: 'meterquarter' }];
    SC.touchScene(s.scene);
    const got = { middle: plan() };
    press(target('up'), 6); press(target('right'), 6);
    got.pressed = cam.plan.bv;                       // before another input: the plan follows the target itself
    got.bright = plan();
    set(LINK, 0); got.unlinked = plan(); set(LINK, 1);
    if (!mutant) {
      press(target('left'), 12); got.dark = plan();
      lab.sim.write(V.user, Uint8Array.of(1, 0, 50, 0, 0xCE, 0xFF, 0, 0)); got.user = plan();
      set(LINK, 0); got.user_unlinked = plan(); set(LINK, 1);
      lab.sim.write(V.user, new Uint8Array(8)); got.again = plan();
      set(METERING, 2); got.esp = plan();
    }
    delete SC.PATTERNS.meterquarter;
    pl.close_session();
    return got;
  };
  const r = await run(), c = await run('meter-centrespot'), all = J(r), near = (p, v) => Math.abs(p.bv - v) <= 4;
  const middle = LEVEL + Math.round(256 * Math.log2(1.75));                                  // three quarters at 1, one at 4
  ok(near(r.middle, middle) && J(r.middle.at) === '[0,0]', `${MODEL}: the AF target in the middle, ${middle}: ${all}`);
  ok(near(r.bright, LEVEL + 512) && r.pressed === r.bright.bv && r.bright.at[0] > 0.1 && r.bright.at[1] < -0.1, `${MODEL}: the target in the bright quarter, ${LEVEL + 512}, planned at its key: ${all}`);
  ok(near(r.dark, LEVEL) && r.dark.at[0] < -0.1 && r.dark.at[1] < -0.1, `${MODEL}: the target in a dark quarter, ${LEVEL}: ${all}`);
  ok(near(r.unlinked, middle) && r.unlinked.at === null, `${MODEL}: the link off, the middle again: ${all}`);
  ok(near(r.user, LEVEL + 512) && J(r.user.at) === '[0.25,-0.25]' && near(r.user_unlinked, middle), `${MODEL}: the user interface's place before the target, with the link alone: ${all}`);
  ok(J(r.again) === J(r.dark) && r.esp.at === null, `${MODEL}: without it the target's place, in ESP none: ${all}`);
  ok(['middle', 'bright', 'unlinked'].every((k) => near(c[k], middle)), `${MODEL}, the control meter-centrespot: the middle at every target: ${J(c)}`);
  if (process.env.OM_EXPOSE_SHOW) console.log(`${MODEL}: ${all}\n control ${J(c)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--meter-old') && !argv.includes('--session') && !argv.includes('--settings') && !argv.includes('--result') && !argv.includes('--meter') && !argv.includes('--movie') && !argv.includes('--spot');
  let n = 0;
  for (const [flag, what, fn] of [['--session', 'the lens and S-EXPOSE', exposeSessions], ['--settings', 'the plan while a setting is made', exposeSetSession],
    ['--result', 'the AE result by the firmware\'s writer', exposeResultSession],
    ['--meter', 'the metering modes on a scene', exposeMeterSession], ['--meter-old', 'the older metering job on a scene', exposeMeterOldSession],
    ['--movie', 'the metering in a movie', exposeMovieSession], ['--spot', 'the spot at the AF target', exposeSpotSession]]) {
    if (!(all && flag !== '--meter-old') && !argv.includes(flag)) continue;              // (--meter-old: not on E143, the default body)
    const r = await fn();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
