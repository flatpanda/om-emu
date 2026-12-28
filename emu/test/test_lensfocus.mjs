// S-LENS's focus distance in the lens driver's state block (src/lab/camapp.mjs LENS_FOCUS, lens_focus; src/fw/facts.mjs
// lensFocus; docs/hle-gaps/4.4.md 4.4.9, 4.4.11):
//   lensfocusUnits    (firmware-free) the fact lens.focus is the state block's +8 on every body with a lens mount and
//                     null on the three without, and no models.mjs entry gives lens_focus
//   lensfocusSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118, E120 and E122, each in a process
//                     of its own), with S-LENS's 12-40 and the scene's live view: the record the getter (E118
//                     0x5012eefb) answers for lens 0 holds the scene's focus distance at +0x0c in mm (the default 8 m,
//                     then 3 m and 10 km as the scene changes), the state block's +8 the same, and the driver's own
//                     distance getter (E118 0x50149760) answers it. Each input is followed by S-EXPOSE's plan, as
//                     Player._apply follows it. Negative control (the mutant no-lens-focus, S-LENS before it): +0x0c
//                     stays 0
//   node emu/test/test_lensfocus.mjs [--units] [--session]          (OM_EMU_MODEL=E118, E120 or E122 for the session)
const J = JSON.stringify;
const FOCUS_AT = 8, RECORD_FOCUS = 0x0C, STATE_E143 = 0xA32CA5F4;
// the record getter and the driver's distance getter by body (D: src/fw/facts.mjs lensFocus)
const GETTERS = {
  E118: { record: 0x5012EEFB, distance: 0x50149760 }, E120: { record: 0x5012C90A, distance: 0x50145C1F }, E122: { record: 0x5013FF91, distance: 0x5015AD55 },
};

export async function lensfocusUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const wrong = Object.entries(FACTS).filter(([, f]) => f.lens.focus !== (f.lens.mount ? FOCUS_AT : null)).map(([k, f]) => [k, f.lens.focus]);
  ok(wrong.length === 0 && FACTS.E118.lens.mount && !FACTS.E145.lens.mount, `the fact lens.focus is +8 with a lens mount, else null: ${J(wrong)}`);
  const hand = Object.keys(MODELS).filter((k) => MODELS[k].lens?.focus !== undefined);
  ok(hand.length === 0, `no body gives lens.focus by hand: ${J(hand)}`);
  return { checks, bad };
}

async function run(mutant, get, STATE) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder, lens: 'stand-in' });
  const r = { steps: [] };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    idle(3000);
    r.slens = pl.stand_ins_in_use().includes('S-LENS');
    for (const change of [{ liveview: true }, { focus_m: 3 }, { focus_m: 10000 }]) {
      pl.run_input({ type: 'scene', change });
      s.camapp.expose();                                     // S-EXPOSE after the input (Player._apply)
      idle(500);
      const rec = lab.call(get.record, { d0: 0 }, null, null, 200000).a0 >>> 0;
      r.steps.push({ focus_m: s.scene.lens.focus_m, record: rec ? lab.sim.u32(rec + RECORD_FOCUS) >>> 0 : null, state: lab.sim.u32(STATE + FOCUS_AT) >>> 0,
        distance: lab.call(get.distance, null, null, null, 200000).d0 >>> 0 });
    }
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function lensfocusSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, A } = await import('../src/fw/model.mjs');
  const get = GETTERS[MODEL], state = A(STATE_E143);
  if (!get) return { checks: 1, bad: [`${MODEL}: not one of ${Object.keys(GETTERS)}`], notes };
  const r = await run(undefined, get, state), m = await run('no-lens-focus', get, state);
  ok(!r.error && r.slens && r.steps.length === 3, `${MODEL}: S-LENS mounts the 12-40 and the three scene steps run: ${r.error ?? J(r)}`);
  const want = [8000, 3000, 10000000];
  ok(J(r.steps.map((x) => x.record)) === J(want), `${MODEL}: the record's +0x0c follows the scene's focus, 8 m, 3 m, 10 km in mm: ${J(r.steps)}`);
  ok(J(r.steps.map((x) => x.state)) === J(want), `${MODEL}: the state block's +8 holds the same: ${J(r.steps)}`);
  ok(J(r.steps.map((x) => x.distance)) === J(want), `${MODEL}: the driver's own distance getter answers it: ${J(r.steps)}`);
  ok(!m.error && m.steps.length === 3 && m.steps.every((x) => x.record === 0),
    `${MODEL}, the mutant no-lens-focus: the record's +0x0c stays 0: ${m.error ?? J(m.steps)}`);
  notes.push(`${MODEL}: ${J(r.steps)}; mutant ${J(m.steps)}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await lensfocusUnits();
    console.log(`S-LENS's focus distance place by body: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await lensfocusSession();
    console.log(`S-LENS's focus distance in the lens record: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
