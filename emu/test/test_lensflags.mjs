// S-LENS's attach and valid flags on a body whose own words they are (src/lab/camapp.mjs LENS_FLAGS; src/fw/models.mjs
// lens_flags; docs/hle-gaps/4.4.md 4.4.8):
//   lensflagsUnits    (firmware-free) only E118 gives lens_flags: its lens 0 connection word 0xa1c00364 and mount
//                     slot 0x6182d0cc
//   lensflagsSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118 in a process of its own), after the
//                     boot with S-LENS's 12-40: the connection word and the mount slot read 1 (lens 1's 0), the lens
//                     record getter 0x5012eefb(0) answers lens 0's record (the word at 0xa1c00608), the slot state
//                     0x5012a866 answers 1 (lens 0 alone), and E143's flag addresses are left as the boot has them.
//                     Negative control (the mutant lens-flags-e143, the behaviour before lens_flags): both words 0, the
//                     getter null, the slot state 0, and E143's two bytes written
//   node emu/test/test_lensflags.mjs [--units] [--session]          (OM_EMU_MODEL=E118 for the session)
const J = JSON.stringify;
const CONN = 0xA1C00364, SLOT = 0x6182D0CC, RECORD0 = 0xA1C00608, GETTER = 0x5012EEFB, SLOTS = 0x5012A866;
const E143_VALID = 0xA32D4B98, E143_ATTACH = 0xA32D4B9A;

export async function lensflagsUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const giving = Object.entries(MODELS).filter(([, m]) => m.lens_flags !== undefined).map(([k, m]) => [k, m.lens_flags]);
  ok(J(giving) === J([['E118', { attach: CONN, valid: SLOT }]]), `only E118 gives lens_flags, {attach 0xa1c00364, valid 0x6182d0cc}: ${J(giving)}`);
  return { checks, bad };
}

async function run(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = {};
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    idle(3000);
    const r16 = (a) => { const b = lab.sim.read(a, 2); return b[0] | b[1] << 8; };
    r.conn = [r16(CONN), r16(CONN + 2)];
    r.slot = [r16(SLOT), r16(SLOT + 2)];
    r.e143 = [lab.sim.read(E143_VALID, 1)[0], lab.sim.read(E143_ATTACH, 1)[0]];
    r.record0 = lab.sim.u32(RECORD0) >>> 0;
    r.getter = lab.call(GETTER, { d0: 0 }, null, null, 200000).a0 >>> 0;
    r.slots = lab.call(SLOTS, null, null, null, 200000).d0 >>> 0;
    r.slens = pl.stand_ins_in_use().includes('S-LENS');
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function lensflagsSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (MODEL_INFO.lens_flags === undefined) return { checks: 1, bad: [`${MODEL}: gives no lens_flags (run with OM_EMU_MODEL=E118)`], notes };
  const r = await run(undefined), m = await run('lens-flags-e143');
  ok(!r.error && r.slens && J(r.conn) === J([1, 0]) && J(r.slot) === J([1, 0]),
    `${MODEL}: S-LENS sets lens 0's connection word and mount slot, lens 1's stay 0: ${r.error ?? J(r)}`);
  ok(r.record0 !== 0 && r.getter === r.record0, `${MODEL}: the record getter 0x5012eefb(0) answers lens 0's record: ${J(r)}`);
  ok(r.slots === 1, `${MODEL}: 0x5012a866 answers 1, lens 0 alone: ${r.slots}`);
  ok(J(r.e143) === J([0, 0]), `${MODEL}: nothing written at E143's flag addresses: ${J(r.e143)}`);
  ok(!m.error && J(m.conn) === J([0, 0]) && J(m.slot) === J([0, 0]) && m.getter === 0 && m.slots === 0 && J(m.e143) === J([1, 1]),
    `${MODEL}, the mutant lens-flags-e143: the words 0, the getter null, the slot state 0, E143's bytes written: ${m.error ?? J(m)}`);
  notes.push(`${MODEL}: ${J(r)}; mutant ${J(m)}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await lensflagsUnits();
    console.log(`S-LENS's flag words by body: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await lensflagsSession();
    console.log(`S-LENS's attach and valid flags in the body's own words: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
