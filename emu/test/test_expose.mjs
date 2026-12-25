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
//                   E144 and E118, whose metering job is not read, refuse a scene with meter=frame
//   exposeMeterSession  S-METER (the same section), on E143, E146 or E147 (OM_EMU_MODEL): the firmware's metering job on
//                   a scene, the metering mode chosen in the camera's menu (Camera menu 1, page 5: ESP, centre-weighted,
//                   spot), each checked by the object the plan reads. A window 2 EV above the scene's level in a wall
//                   2 EV below it gives a plan of its own to each mode, the spot's 2 EV above; the plan follows the mode
//                   as the menu closes. A grey card gives the plan S-EXPOSE's one BV gives, at EV 6, 12 and 16, but in
//                   ESP at EV 16, where the firmware's ESP takes a quarter off what lies above BV 9 (E143 0x50558c0b,
//                   D). Control: with the scene's meter back at ev the three modes plan the window alike
//   node emu/test/test_expose.mjs [--session | --settings | --result | --meter]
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
  input({ type: 'scene', change: { liveview: true, preset: 'static' } }, 300);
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
const OBJECT_GET = 0x500417DA, NO_FACE = 2560;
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
    if (!cam.can_meter()) {
      pl.apply({ type: 'scene', change: { meter: 'frame' }, t_wall: pl.wall(), seq: ++seq });
      out.refused = pl.input_error ?? 'accepted';
    }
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
  const METERS = ['E143', 'E146', 'E147'].includes(who);
  ok(METERS ? r.refused === null : /meter frame.*S-METER/.test(r.refused), `${who}: meter=frame ${METERS ? 'is taken' : 'refused'}: ${r.refused}`);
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--session') && !argv.includes('--settings') && !argv.includes('--result') && !argv.includes('--meter');
  let n = 0;
  for (const [flag, what, fn] of [['--session', 'the lens and S-EXPOSE', exposeSessions], ['--settings', 'the plan while a setting is made', exposeSetSession],
    ['--result', 'the AE result by the firmware\'s writer', exposeResultSession],
    ['--meter', 'the metering modes on a scene', exposeMeterSession]]) {
    if (!all && !argv.includes(flag)) continue;
    const r = await fn();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exit(n ? 1 : 0);
}
