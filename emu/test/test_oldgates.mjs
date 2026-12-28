// Control camapp 3 on older bodies whose S1 gates the lab opens (E144, E148, E139; docs/model-survey.md finding 188):
//   oldGatesSession  (firmware, the body of OM_EMU_MODEL) under --camapp 3, with no poke: the session opens with
//               H-IMGPROINIT on the older board's imgpro unit (src/dev/imgpro.mjs layout 2), the application's own boot
//               events bring the still-shooting reactive out of its state 3 (camapp.mjs boot_objects), the lens
//               driver's state answers 0 and the through state word is taken over; S1 takes the shooting sequence from its
//               standby (101) on to 103 and CapTak_Take calls the take API with 0x20; S2 there asks for the picture, not
//               with the API's 0x40 (S2's call in phase 102, as on E143 without S-TAKERDY, test_take_ready.mjs), and the
//               shot ends in 101 with its picture on the card (finding 192: S-TAKERDY and S-TAKEPIC, not S-RELSEQ;
//               test_takeold.mjs). Controls: without the lens lock halfword (the mutant no-lenslock) or without
//               S-THRTAKEOVER (no-thrtakeover) S1 leaves the sequence at 101, nothing asks the take API and no picture
//               is taken;
//               under control camapp 1, the default, the through state word is not written, and the lock halfword only by
//               the native lens's own driver (E144, E148; their no-lenslock run has S-LENS, whose write it is).
//   node emu/test/test_oldgates.mjs             (OM_EMU_MODEL=E144, E148 or E139)
const J = JSON.stringify, h8 = (v) => '0x' + (v >>> 0).toString(16);
// the lens state function and its lock halfword, the through state word, the shooting phase query and the take API (D)
const BODIES = {
  E144: { lens: 0x500EC822, lock: 0x62061366, word: 0x61E452DC, phase: 0x50834E83, take: 0x502F96C1 },
  E148: { lens: 0x500EC831, lock: 0x62063766, word: 0x61E45D1C, phase: 0x50835304, take: 0x502FD8AC },
  E139: { lens: 0x500ED501, lock: 0x620A1366, word: 0x61E86CCC, phase: 0x507F06FC, take: 0x502F6864 },
};
const STATIC = 0x02010202, TAKEN_OVER = 0x01010202, STANDBY = 101, S1_READY = 103;

async function run(B, { mutant, camapp = '3', lens } = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, lens });
  const r = { asked: [], phases: [] };
  try {
    pl.open_session();
    if (pl.phase !== 'running') throw new Error(`the open: ${pl.phase} ${pl.error?.message ?? ''}`);
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, way) => { s.key(k, way); ca.pump(); };
    const call = (fn) => lab.call(fn, null, null, null, 200000).d0 >>> 0;
    idle(1500);
    r.components = !!ca.status().components;
    r.lock = lab.sim.u32(B.lock) & 0xffff; r.word = lab.sim.u32(B.word) >>> 0; r.lens = call(B.lens);
    lab.observe(B.take, (_, regs) => { r.asked.push(regs.d0 >>> 0); }, 'test: the take API');
    r.phases.push(call(B.phase));
    key('s1', 'down'); idle(600); r.phases.push(call(B.phase)); r.s1 = r.asked.splice(0);
    key('s2', 'down'); idle(600); r.s2 = r.asked.splice(0);
    key('s2', 'up'); key('s1', 'up'); idle(2500); r.phases.push(call(B.phase));
    r.files = s.storage.files.map((f) => [f.path, f.size]);
    r.used = pl.stand_ins_in_use();
    const unit = lab.sim.m.devices.imgpro;
    r.unit = unit && { ...unit.cfg, runs: unit.runs };
  } catch (e) { r.error = String(e?.stack ?? e).slice(0, 700); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function oldGatesSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs'), B = BODIES[MODEL], native = MODEL_INFO.lens_native === true;
  if (!B) return { checks: 1, bad: [`${MODEL}: not a body of this test (${Object.keys(BODIES).join(', ')})`] };
  const picture = (r) => r.files?.length === 1 && /\.JPG$/.test(r.files[0][0]) && r.files[0][1] > 10000;
  const r = await run(B);
  ok(!r.error && r.components, `${MODEL}: control camapp 3 opens and the still-shooting reactive leaves its state 3: ${r.error ?? r.components}`);
  ok(r.unit?.base === 0x9CB00000 && r.unit.irq === 152 && r.unit.layout === 2 && r.used?.includes('H-IMGPROINIT'), `${MODEL}: H-IMGPROINIT on the older board's unit: ${J(r.unit)}`);
  ok(r.lock === 1 && r.lens === 0 && r.word === TAKEN_OVER && r.used?.includes('S-THRTAKEOVER'), `${MODEL}: the lens lock ${r.lock}, the lens state ${r.lens}, the through state ${h8(r.word)}`);
  ok(J(r.phases) === J([STANDBY, S1_READY, STANDBY]), `${MODEL}: the sequence's phase before S1, at S1 and after the shot: ${J(r.phases)}`);
  ok(J(r.s1) === '[32]' && !r.s2.length, `${MODEL}: the take API asked with 0x20 at S1 and with no control 0x40 at S2 (the request of phase 102): ${J(r.s1)} ${J(r.s2)}`);
  ok(picture(r) && r.used?.includes('S-TAKEPIC') && r.used.includes('S-TAKERDY') && !r.used.includes('S-RELSEQ'), `${MODEL}: S-TAKEPIC's picture on the card: ${J(r.files)}`);
  for (const [mutant, gate] of [['no-lenslock', (m) => m.lock === 0 && m.lens === 1 && m.word === TAKEN_OVER], ['no-thrtakeover', (m) => m.lock === 1 && m.lens === 0 && m.word === STATIC]]) {
    const m = await run(B, { mutant, lens: mutant === 'no-lenslock' ? 'stand-in' : undefined });
    ok(!m.error && gate(m) && J(m.phases) === J([STANDBY, STANDBY, STANDBY]) && !m.s1.length && !m.s2.length && m.files.length === 0,
      `${MODEL}, the mutant ${mutant}: S1 refused, the sequence at 101, the take API not asked, no picture: ${m.error ?? J([m.lock, m.lens, h8(m.word), m.phases, m.s1, m.s2, m.files])}`);
  }
  const c1 = await run(B, { camapp: '1' });
  ok(!c1.error && c1.lock === (native ? 1 : 0) && c1.word === STATIC && !c1.used.includes('S-THRTAKEOVER') && !c1.used.includes('H-IMGPROINIT') && picture(c1),
    `${MODEL}, control camapp 1: the through word not written, the lock only by the native lens, the picture as before: ${c1.error ?? J([c1.lock, h8(c1.word), c1.files])}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await oldGatesSession();
  console.log(`the S1 gates of the older bodies: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exitCode = r.bad.length ? 1 : 0;
}
