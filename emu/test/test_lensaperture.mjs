// S-LENS's apertures and S-EXPOSE's plan on E118 (src/fw/models.mjs E118 overrides 0x502a63c2 and ae_plan;
// src/lab/camapp.mjs LENS_DERIVE, PLAN; docs/hle-gaps/4.4.md 4.4.10):
//   lensapertureUnits    (firmware-free) E118's table places S-LENS's aperture derive at 0x50127e05 by its override,
//                        with evidence, and only E118 gives ae_plan, Tv / Sv / Av at +2 / +6 / +10
//   lensapertureSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118 in a process of its own), with
//                        S-LENS's 12-40 and the scene's live view at EV 12: the derive has copied the zoom entry's
//                        apertures (F2.8, F22: 761, 2283) to 0x6182d09e / 0x6182d0a0; the plan's Av is 1276 (F5.6) and
//                        Sv 1536 (ISO 200), as on E143 for the same scene; the firmware's own Tv and Av properties
//                        (0xa02a, 0xa03a, through its getter 0x50055ba6) equal the plan's Tv and Av. Negative control:
//                        with the two apertures cleared, the next plan's Av is 0, as before the override
//   node emu/test/test_lensaperture.mjs [--units] [--session]          (OM_EMU_MODEL=E118 for the session)
const J = JSON.stringify;
const DERIVE_E143 = 0x502A63C2, DERIVE = 0x50127E05;
const AP_RANGE = [0x6182D09E, 0x6182D0A0], PROP_GET = 0x50055BA6, PROP_TV = 0xA02A, PROP_AV = 0xA03A;

export async function lensapertureUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const at = PORTS.E118?.[DERIVE_E143];
  ok(at === DERIVE, `E118's table places the aperture derive at 0x50127e05, not the leg map's 0x501277fa: ${at?.toString(16)}`);
  const o = MODELS.E118.overrides?.['0x502a63c2'];
  ok(o?.to === '0x50127e05' && /0x5012ef57/.test(o.why) && /0x6182d09e/.test(o.why) && /0x501277fa/.test(o.why),
    `E118's override gives the derive with its evidence: ${J(o)}`);
  const giving = Object.entries(MODELS).filter(([, m]) => m.ae_plan !== undefined).map(([k, m]) => [k, m.ae_plan]);
  ok(J(giving) === J([['E118', { tv: 2, sv: 6, av: 10 }]]), `only E118 gives ae_plan, Tv / Sv / Av at +2 / +6 / +10: ${J(giving)}`);
  return { checks, bad };
}

async function run() {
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
  if (MODEL_INFO.ae_plan === undefined) return { checks: 1, bad: [`${MODEL}: gives no ae_plan (run with OM_EMU_MODEL=E118)`], notes };
  const r = await run();
  ok(!r.error && r.slens && r.plan, `${MODEL}: S-LENS mounts the 12-40 and S-EXPOSE plans the live view: ${r.error ?? J(r)}`);
  ok(J(r.range) === J([761, 2283]), `${MODEL}: the derive copied the zoom entry's apertures F2.8 / F22 to 0x6182d09e / 0x6182d0a0: ${J(r.range)}`);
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
    console.log(`S-LENS's apertures in E118's exposure plan: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
