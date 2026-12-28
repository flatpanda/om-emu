// S-OUTDISP at the monitor's normal position (camapp.mjs S-OUTDISP, A-MONPINS-2; docs/hle-gaps/4.7.md 4.7.32), on the
// process's model: E143, E146 or E147 (OM_EMU_MODEL), under the body's default control (camapp 3):
//   outdispSession  the default start (the normal position 2), 2 s, then the eye sensor to the EVF and back: the
//                   firmware's own output change both ways (the EVF opened and the output-device property 8, then the
//                   TFT and 1), every getOutputDisplay (0x5104fd44) on the way to the EVF answered 6 by the function
//                   itself, S-OUTDISP answering none and not listed. Controls: monpins-selfie (the selfie position 4)
//                   makes the same switch with S-OUTDISP answering and listed; there with S-OUTDISP passed through the
//                   function answers 2 and the application makes no output change (shutter spec section 7 item 53),
//                   which the step records as not made (play.mjs native_switch, output_choice);
//                   an EVF start at the normal position: the eye sensor's driver has the eye at the finder from the
//                   start (E143, E146: H-EYEPIN, 4.7.70; E147: S-EYEPROX, 4.7.72), so S-OUTDISP does not answer; with
//                   the state not yet set (the mutant no-eyedriver) it answers and is listed
//   node emu/test/test_outdisp.mjs
const BODIES = new Set(['E143', 'E146', 'E147']);
const EYE_LABEL = { E143: 'H-EYEPIN', E146: 'H-EYEPIN', E147: 'S-EYEPROX' };   // (the eye sensor's driver: test_eyedrv.mjs)
const GETOUTPUT = 0x5104FD44, INTERNAL_EVF = 6, TFT = 2, PROP_EVF = 8, PROP_TFT = 1;

const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};

// a session on the process's model: the start, 2 s (E147's first eye event right after the open makes no change in
// its step, with S-OUTDISP or without, X), then the eye sensor's two switches; passOff: S-OUTDISP passed through
async function eyeRound({ mutant = null, device = null, passOff = false } = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { A } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true,
    ...(mutant && { x_mutant: mutant }), ...(device && { device }) }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, go = A(GETOUTPUT);
  // the function's own answers, read at each caller's return (the calls S-OUTDISP finishes are not the function's)
  const answers = [];
  lab.wrap(go, (prev) => (h, r) => {
    const ra = r.mdr >>> 0, n0 = s.camapp.outdisp_answers;
    if (passOff) { lab.passthrough(r); } else prev(h, r);
    if (s.camapp.outdisp_answers !== n0) { answers.push(['S-OUTDISP', s.device, INTERNAL_EVF]); return; }
    const rec = ['own', s.device, null];
    answers.push(rec);
    if (!lab.hooks.has(ra)) lab.hook_rt(ra, (hh, rr) => { rec[2] = rr.d0 >>> 0; lab.hooks.delete(ra); lab.passthrough(rr); }, 'test: getOutputDisplay\'s answer', true);
  });
  const r = { start: { device: s.device, used: pl.stand_ins_in_use(), answers0: s.camapp.outdisp_answers }, steps: [] };
  pl.run_input({ type: 'token', token: 'WAIT:2000' });
  for (const want of [s.device === 'evf' ? 'tft' : 'evf', s.device === 'evf' ? 'evf' : 'tft']) {
    answers.length = 0;
    let rec = null, err = null;
    try { rec = pl.run_input({ type: 'key', id: 'eye', action: 'down' }); } catch (e) { err = e.message; }
    r.steps.push({ want, err, device: s.device, changed: rec?.switch?.changed ?? null, opened: rec?.switch?.opened ?? null,
      property: rec?.switch?.property ?? null, unmade: rec?.switch_unmade ?? null,
      answers: answers.filter(([, , v]) => v !== null).map((x) => [...x]) });       // (the lab's own question, output_choice, returns to no caller)
    if (err) break;
  }
  r.outdisp = s.camapp.outdisp_answers;
  r.used = pl.stand_ins_in_use();
  r.position = s.monitor_normal;
  pl.close_session();
  return r;
}

export async function outdispSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!BODIES.has(MODEL)) { ok(false, `${MODEL}: not a body of this test (${[...BODIES].join(', ')})`); return t; }
  const show = (x) => JSON.stringify(x);
  // the default: the normal position, the firmware's own answer
  const n = await eyeRound();
  const [to, back] = n.steps;
  ok(n.position && to && !to.err && to.changed && to.device === 'evf' && to.property === PROP_EVF && to.opened?.[1] === '0x00000002',
    `${MODEL}: the normal start's eye sensor to the EVF: ${show(to)}`);
  ok(to && to.answers.length > 0 && to.answers.every(([who, dev, v]) => who === 'own' && dev === 'evf' && v === INTERNAL_EVF),
    `${MODEL}: on the way to the EVF getOutputDisplay answers ${INTERNAL_EVF} itself: ${show(to?.answers)}`);
  ok(back && !back.err && back.changed && back.device === 'tft' && back.property === PROP_TFT && back.answers.length > 0 && back.answers.every(([who, , v]) => who === 'own' && v === TFT),
    `${MODEL}: and back to the TFT, the function's own ${TFT}: ${show(back)}`);
  ok(n.outdisp === 0 && !n.used.includes('S-OUTDISP') && !n.start.used.includes('S-OUTDISP') && n.used.includes(EYE_LABEL[MODEL]),
    `${MODEL}: S-OUTDISP answered ${n.outdisp} time(s) and is ${n.used.includes('S-OUTDISP') ? '' : 'not '}listed`);
  // control: the selfie position, where S-OUTDISP still answers
  const sl = await eyeRound({ mutant: 'monpins-selfie' });
  ok(!sl.position && sl.steps.length === 2 && sl.steps.every((x) => !x.err && x.changed) && sl.outdisp > 0 && sl.used.includes('S-OUTDISP')
    && sl.steps[0].answers.some(([who]) => who === 'S-OUTDISP'),
    `${MODEL}: control monpins-selfie: the switches made with S-OUTDISP answering ${sl.outdisp} time(s), listed ${sl.used.includes('S-OUTDISP')}: ${show(sl.steps)}`);
  // control: the selfie position with S-OUTDISP passed through: the function answers the TFT and nothing changes
  const so = await eyeRound({ mutant: 'monpins-selfie', passOff: true });
  const s0 = so.steps[0];
  ok(s0 && s0.err === null && s0.changed === false && s0.device === 'tft' && /keeps its output on the tft/.test(s0.unmade ?? '') && s0.answers.length > 0 && s0.answers.every(([who, , v]) => who === 'own' && v === TFT),
    `${MODEL}: control monpins-selfie, S-OUTDISP passed through: getOutputDisplay answers ${TFT} and no change: ${show(so.steps)}`);
  // an EVF start at the normal position with the eye at the finder from the driver's start: the function's own answer
  {
    const p = await eyeRound({ device: 'evf' });
    ok(p.position && p.start.device === 'evf' && p.outdisp === 0 && !p.used.includes('S-OUTDISP') && p.steps.length === 2 && p.steps.every((x) => !x.err && x.changed),
      `${MODEL}: the EVF start with the eye at the finder: S-OUTDISP answered ${p.outdisp} time(s): ${show(p.steps)}`);
  }
  // control: an EVF start at the normal position, the eye state not yet set: S-OUTDISP answers there
  const e = await eyeRound({ device: 'evf', mutant: 'no-eyedriver' });
  ok(e.position && e.start.device === 'evf' && e.start.answers0 > 0 && e.start.used.includes('S-OUTDISP') && e.steps.length === 2 && e.steps.every((x) => !x.err && x.changed),
    `${MODEL}: control the EVF start: S-OUTDISP answered ${e.start.answers0} time(s) at the start, listed ${e.start.used.includes('S-OUTDISP')}: ${show(e.steps)}`);
  ok(e.steps[1]?.answers.length > 0 && e.steps[1].answers.every(([who, dev, v]) => who === 'own' && dev === 'evf' && v === INTERNAL_EVF),
    `${MODEL}: the EVF start's switch back to the EVF: the function's own ${INTERNAL_EVF}: ${show(e.steps[1]?.answers)}`);
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await outdispSession();
  console.log(`S-OUTDISP at the normal position: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
