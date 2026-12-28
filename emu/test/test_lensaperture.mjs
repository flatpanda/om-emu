// S-LENS's apertures and S-EXPOSE's plan (src/fw/facts.mjs lensAperture, aePlan; src/lab/camapp.mjs LENS_DERIVE, PLAN;
// docs/hle-gaps/4.4.md 4.4.10, 4.4.11):
//   lensapertureUnits    (firmware-free) the port tables of E118, E120 and E122 place S-LENS's aperture derive at the
//                        rule's function, not the maps'; the fact ae_plan gives Tv / Sv / Av at +2 / +6 / +10 on the
//                        three, +4 / +8 / +12 on E145, E129 and E132 and E143's +6 / +10 / +14 on the other bodies; no
//                        models.mjs entry gives either
//   lensapertureSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118, E120 and E122, each in a
//                        process of its own; the addresses here are E118's), with S-LENS's 12-40 and the scene's live
//                        view at EV 12: the derive has copied the zoom entry's apertures (F2.8, F22: 761, 2283) to
//                        0x6182d09e / 0x6182d0a0; the plan's Av is 1276 (F5.6) and Sv 1536 (ISO 200), as on E143 for
//                        the same scene; the firmware's own Tv and Av properties (0xa02a, 0xa03a, through its getter
//                        0x50055ba6) equal the plan's Tv and Av. Negative control: with the two apertures cleared, the
//                        next plan's Av is 0, as before the derive was placed
//                        E122's compensation dial starts at 0 EV (test_compdial.mjs)
//   tgplanSession        (firmware) on E145, E129 or E132 (the TG-7, the TG-5 and its industrial version; docs/
//                        model-survey.md finding 175), past the date and time setting their start opens: at EV 12, 8,
//                        15 and 12 again S-EXPOSE's plan keeps Tv + Av - Sv = BV, is what the shooting screen shows (1/500
//                        F2.8, 1/60 F2.0, 1/500 F8.0, ISO 100) and what the firmware's Tv, Sv and Av properties
//                        hold. Negative control: the block the maps gave for the plan reads 0 at each brightness
//   node emu/test/test_lensaperture.mjs [--units] [--session]   (OM_EMU_MODEL=E118, E120, E122, E145, E129 or E132 for
//                        the session)
const J = JSON.stringify, H = (v) => (v === undefined ? 'none' : '0x' + v.toString(16));
const DERIVE_E143 = 0x502A63C2, PROP_TV = 0xA02A, PROP_AV = 0xA03A, PROP_SV = 0xC55A;
const AE_PLAN = 0x62A919DC;
// by body (D): the derive, the maps' place of it, the two apertures it copies and the property getter
const BODIES = {
  E118: { derive: 0x50127E05, map: 0x501277FA, range: [0x6182D09E, 0x6182D0A0], prop_get: 0x50055BA6 },
  E120: { derive: 0x50126264, map: 0x50125C59, range: [0x6182D70E, 0x6182D710], prop_get: 0x50055B64 },
  E122: { derive: 0x50138E62, map: 0x50138857, range: [0x6184D706, 0x6184D708], prop_get: 0x500540CE },
};
// the built-in-lens bodies (D): the plan's block by the rule, the maps' place of it, and the property getter; the keys
// that leave the date and time setting (test_storage.mjs START_PROMPT)
const TG = {
  E145: { plan: 0x61D3AA34, map: 0x61D319FA, prop_get: 0x5003DDD3, keys: ['menu'] },
  E129: { plan: 0x6267A520, map: 0x62672284, prop_get: 0x5003E656, keys: ['menu'] },
  E132: { plan: 0x6267E920, map: 0x6267664C, prop_get: 0x5003E623, keys: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] },
};
// by the scene's EV: the plan [Tv, Sv, Av] and the screen's shutter, f-number and ISO (X, E145's and E129's frames)
const TG_PLANS = [[12, [2322, 1280, 750], [500, 2.8, 100]], [8, [1536, 1298, 530], [60, 2.0, 100]], [15, [2322, 1280, 1518], [500, 8.0, 100]], [12, [2322, 1280, 750], [500, 2.8, 100]]];
const PLAN_FIELDS = { E118: [2, 6, 10], E120: [2, 6, 10], E122: [2, 6, 10], E145: [4, 8, 12], E129: [4, 8, 12], E132: [4, 8, 12] };

export async function lensapertureUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS, FACTS } = await import('../src/fw/ports.mjs');
  for (const [code, { derive, map }] of Object.entries(BODIES)) {
    const at = PORTS[code]?.[DERIVE_E143];
    ok(at === derive && FACTS[code].lens.aperture === derive, `${code}'s table places the aperture derive at ${H(derive)}, not the map's ${H(map)}: ${H(at)}`);
  }
  const wrong = Object.entries(FACTS).filter(([k, f]) => J([f.ae_plan.tv, f.ae_plan.sv, f.ae_plan.av]) !== J(PLAN_FIELDS[k] ?? [6, 10, 14])).map(([k, f]) => [k, f.ae_plan]);
  ok(wrong.length === 0, `the plan's Tv / Sv / Av fields by body: ${J(wrong)}`);
  for (const [code, { plan, map }] of Object.entries(TG)) {
    const at = PORTS[code]?.[AE_PLAN];
    ok(at === plan && FACTS[code].ae.plan === plan, `${code}'s table places the exposure plan at ${H(plan)}, not the map's ${H(map)}: ${H(at)}`);
  }
  const hand = Object.keys(MODELS).filter((k) => MODELS[k].ae_plan !== undefined || MODELS[k].overrides?.['0x502a63c2']?.to);
  ok(hand.length === 0, `no body gives the derive or the plan's fields by hand: ${J(hand)}`);
  return { checks, bad };
}

async function player() {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  return new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder, lens: 'stand-in' });
}

async function run({ range: AP_RANGE, prop_get: PROP_GET }) {
  const pl = await player(), r = {};
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const u16 = (a) => { const v = lab.sim.read(a, 2); return v[0] | v[1] << 8; };
    const prop = (id) => ((lab.call(PROP_GET, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 & 0xFFFF) << 16) >> 16;
    idle(3000);
    r.slens = pl.stand_ins_in_use().includes('S-LENS');
    pl.run_input({ type: 'scene', change: { liveview: true } });
    const p = s.camapp.expose();                             // S-EXPOSE after the input (Player._apply)
    idle(500);
    r.ev = s.scene.ev;
    r.range = AP_RANGE.map(u16);
    r.plan = p && { tv: p.tv, sv: p.sv, av: p.av };
    r.props = { tv: prop(PROP_TV), av: prop(PROP_AV) };
    for (const a of AP_RANGE) lab.sim.write(a, Uint8Array.of(0, 0));          // the control: the derive's apertures cleared
    const c = s.camapp.expose();
    r.control = c && { tv: c.tv, sv: c.sv, av: c.av };
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

// a built-in-lens body's plans at TG_PLANS' brightnesses: [{ev, bv, plan, props, map}]
async function runTg({ map, prop_get, keys }) {
  const pl = await player(), r = { rows: [] };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const s16 = (v) => (v << 16) >> 16, prop = (id) => s16(lab.call(prop_get, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0);
    idle(1500);
    for (const id of keys) { pl.run_input({ type: 'key', id, action: 'down' }); idle(150); pl.run_input({ type: 'key', id, action: 'up' }); idle(600); }
    for (const [ev] of TG_PLANS) {
      pl.run_input({ type: 'scene', change: { ev } });
      const p = s.camapp.expose();
      idle(200);
      r.rows.push({ ev, bv: p?.bv, plan: p && [p.tv, p.sv, p.av], shows: p && [1 / p.shutter_s, p.aperture, p.iso], props: [PROP_TV, PROP_SV, PROP_AV].map(prop), map: [...lab.sim.read(map, 16)].some((b) => b) });
    }
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function tgplanSession(MODEL) {
  const bad = [], r = await runTg(TG[MODEL]);
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  ok(!r.error && r.rows.length === TG_PLANS.length, `${MODEL}: S-EXPOSE plans at each brightness: ${r.error ?? J(r)}`);
  r.rows.forEach((x, k) => {
    const [ev, plan, screen] = TG_PLANS[k];
    ok(J(x.plan) === J(plan) && x.plan?.[0] + x.plan?.[2] - x.plan?.[1] === x.bv && x.bv === (ev - 5) * 256, `${MODEL}, EV ${ev}: the plan's Tv, Sv and Av ${J(plan)}, Tv + Av - Sv the BV: ${J(x)}`);
    // (within a sixth of a stop of the screen's nominal values)
    ok(x.shows?.every((v, i) => Math.abs(Math.log2(v / screen[i])) * (i === 1 ? 2 : 1) < 1 / 6), `${MODEL}, EV ${ev}: the plan is the screen's 1/${screen[0]} F${screen[1]} ISO ${screen[2]}: ${J(x.shows)}`);
    ok(J(x.props) === J(plan), `${MODEL}, EV ${ev}: the firmware's Tv, Sv and Av properties are the plan's: ${J(x.props)}`);
    ok(x.map === false, `${MODEL}, EV ${ev}, the control: the maps' place of the plan ${H(TG[MODEL].map)} reads 0`);
  });
  return { checks, bad, notes: [`${MODEL}: ${J(r.rows.map((x) => [x.ev, ...(x.plan ?? [])]))}`] };
}

export async function lensapertureSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (TG[MODEL]) return tgplanSession(MODEL);
  const d = BODIES[MODEL];
  if (!d) return { checks: 1, bad: [`${MODEL}: not one of ${[...Object.keys(BODIES), ...Object.keys(TG)]}`], notes };
  const r = await run(d);
  ok(!r.error && r.slens && r.plan, `${MODEL}: S-LENS mounts the 12-40 and S-EXPOSE plans the live view: ${r.error ?? J(r)}`);
  ok(J(r.range) === J([761, 2283]), `${MODEL}: the derive copied the zoom entry's apertures F2.8 / F22 to ${d.range.map(H).join(' / ')}: ${J(r.range)}`);
  ok(r.ev === 12 && r.plan?.av === 1276 && r.plan?.sv === 1536, `${MODEL}: at EV 12 the plan is F5.6 (Av 1276) at ISO 200 (Sv 1536), E143's for the scene: ${J(r)}`);
  ok(r.plan && r.props.av === r.plan.av && r.props.tv === r.plan.tv, `${MODEL}: the firmware's Tv and Av properties are the plan's: ${J(r.props)} ${J(r.plan)}`);
  ok(r.control?.av === 0, `${MODEL}, the control: with the derive's apertures cleared the plan's Av is 0: ${J(r.control)}`);
  notes.push(`${MODEL}: ${J(r)}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await lensapertureUnits();
    console.log(`S-LENS's aperture derive and S-EXPOSE's plan fields by body: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await lensapertureSession();
    console.log(`S-LENS's apertures in the exposure plan: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
