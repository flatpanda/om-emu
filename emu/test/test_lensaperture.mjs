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
//                        E122 runs with its compensation dial at 0: UI_IN's position switch 0x1905 has 19 positions,
//                        and the lab's idle one, the second, is +2.7 EV (X: the shooting screen; the plan then Tv
//                        1710, Av 935), the tenth 0
//   node emu/test/test_lensaperture.mjs [--units] [--session]   (OM_EMU_MODEL=E118, E120 or E122 for the session)
const J = JSON.stringify, H = (v) => (v === undefined ? 'none' : '0x' + v.toString(16));
const DERIVE_E143 = 0x502A63C2, PROP_TV = 0xA02A, PROP_AV = 0xA03A;
// by body (D): the derive, the maps' place of it, the two apertures it copies and the property getter
const BODIES = {
  E118: { derive: 0x50127E05, map: 0x501277FA, range: [0x6182D09E, 0x6182D0A0], prop_get: 0x50055BA6 },
  E120: { derive: 0x50126264, map: 0x50125C59, range: [0x6182D70E, 0x6182D710], prop_get: 0x50055B64 },
  E122: { derive: 0x50138E62, map: 0x50138857, range: [0x6184D706, 0x6184D708], prop_get: 0x500540CE },
};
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
  const hand = Object.keys(MODELS).filter((k) => MODELS[k].ae_plan !== undefined || MODELS[k].overrides?.['0x502a63c2']?.to);
  ok(hand.length === 0, `no body gives the derive or the plan's fields by hand: ${J(hand)}`);
  return { checks, bad };
}

async function run({ range: AP_RANGE, prop_get: PROP_GET }) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = {};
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

export async function lensapertureSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const d = BODIES[MODEL];
  if (!d) return { checks: 1, bad: [`${MODEL}: not one of ${Object.keys(BODIES)}`], notes };
  if (MODEL === 'E122') MODEL_INFO.switch_idle = { ...MODEL_INFO.switch_idle, 0x1905: 9 };      // the compensation dial at 0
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
