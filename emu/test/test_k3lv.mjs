// S-K3IMG and the display switch on the kind-3 VSC (the E118 family; src/lab/display.mjs live_view_k3, src/lab/play.mjs
// live_switch and connect; src/fw/facts.mjs connectStateAt and switchReaders, src/fw/models.mjs
// date_prompt_panel; docs/hle-gaps/4.9.md 4.9.4, 4.9.5):
//   k3lvUnits    (firmware-free) the facts the rules read: the connect state at +12 on the family alone, the switch's
//                two module-9 reads on E118, E122 and E120, none on E146 and E147; no hand value of
//                the gesture mask on any body, the clock prompt's panel 206 on the family and nine of the E144 family;
//                the kind-3 flag is the family's alone
//   k3lvSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118, E122 and E120, each in a process of
//                its own), from the shooting screen (panel 10): live view on puts the scene on the TFT (the frame
//                differs from live view off) with the lab's IMG1 attach in the channel; the eye sensor switches to the
//                EVF (1024 x 768, the attach follows) and back to the TFT with H-CONNECT, H-EYESTATE, A-TPMASK-1 and
//                the module 9 check all on; live view off takes the scene away (the image plane has one colour, where
//                the scene had many), and the switches pass without it; S-K3IMG and S-EYEWORD are listed in use (H-REQ
//                not). Image Aspect at 3:2, 16:9, 1:1, 3:4 and 4:3 on
//                each display (docs/hle-gaps/4.2.md 4.2.13): the scene's pixels, told by the mutant k3-no-img1's
//                frames, fill the rectangle of that ratio in the middle of the display and none lies outside it;
//                control: the mutant lv-scaled, the whole view at each. A second session switches both ways from the
//                start's clock prompt (panel 206), which ends in the switch's step. Negative controls: the mutant
//                k3-no-eye-event (S-EYEWORD without the module event) ends the switch from the prompt on the prompt again; on
//                E118 the mutant k3-no-img1 (no attach) leaves the live-view frame as with live view off, and the
//                mutant k3-connect-131 (E143's index, 0x9622 on E118) fails H-CONNECT
//   node emu/test/test_k3lv.mjs [--units] [--session]          (OM_EMU_MODEL=E118, E122 or E120 for the session)
import { ASPECTS, changedBox, colours, fitted } from './test_k2lv.mjs';
const J = JSON.stringify;

export async function k3lvUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODELS } = await import('../src/fw/models.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const K3 = ['E118', 'E122', 'E120'], giving = (of) => Object.fromEntries(Object.entries(of).filter(([, v]) => v !== undefined));
  const at = Object.entries(FACTS).filter(([, f]) => f.connect_state?.at === 12).map(([k]) => k).sort();
  ok(J(at) === J([...K3].sort()), `the connect state is at +12 on the E118 family alone: ${J(at)}`);
  const m9 = ['E118', 'E122', 'E120', 'E146', 'E147'].map((k) => FACTS[k].app?.module9_switch);
  ok(J(m9) === J([[0x506AD8ED, 0x506ADC1B], [0x5069C251, 0x5069C57F], [0x5065A751, 0x5065AA7F], [], []]), `the switch's two module-9 reads on the family, none on E146 and E147: ${J(m9)}`);
  ok(Object.values(MODELS).every((m) => m.gui_touch === undefined), 'no hand value of the shooting screen\'s gesture mask is left (the fact gui_touch, test/test_eyeplay.mjs)');
  const prompts = giving(Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, m.date_prompt_panel])));
  const P206 = [...K3, 'E144', 'E139', 'E134', 'E137', 'E125', 'E140', 'E130', 'E142', 'E133'].sort();
  ok(J(Object.keys(prompts).filter((m) => prompts[m] === 206).sort()) === J(P206) && prompts.E148 === 324 && ['E145', 'E129', 'E132'].every((m) => prompts[m] === null) && Object.keys(prompts).length === P206.length + 4,
    `the clock prompt's panel 206 on ${P206.join(', ')}, E148's 324, none on E145, E129 and E132: ${J(prompts)}`);
  const { FAMILIES } = await import('../src/fw/board.mjs');
  const k3 = Object.entries(FAMILIES).filter(([, f]) => f.vsc?.kind === 3).map(([k]) => k);
  ok(J(k3) === J(['E118']), `the kind-3 VSC is the E118 family's alone: ${J(k3)}`);
  return { checks, bad };
}

const mainSteps = (r, { s, pl, idle, step }) => {
  idle(5000);                                    // past the start's panel 206 to the shooting screen (panel 10)
  r.panel = s.lab.panels.at(-1)?.[1];
  step('tft', () => {});
  step('lv on', () => { pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey' } }); idle(500); });
  step('evf', () => { pl.run_input({ type: 'switch', id: 'eye', value: 1 }); idle(800); });
  step('tft again', () => { pl.run_input({ type: 'switch', id: 'eye', value: 0 }); idle(800); });
  step('lv off', () => { pl.run_input({ type: 'scene', change: { liveview: false } }); idle(500); });
  step('evf, lv off', () => { pl.run_input({ type: 'switch', id: 'eye', value: 1 }); idle(800); });
  step('tft, lv off', () => { pl.run_input({ type: 'switch', id: 'eye', value: 0 }); idle(800); });
};
// Image Aspect on each display with the live view on; the frames kept
const aspectSteps = (r, { s, pl, idle, step, set, fns }) => {
  idle(5000);
  pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey' } }); idle(500);
  for (const device of ['tft', 'evf']) {
    if (device === 'evf') { pl.run_input({ type: 'switch', id: 'eye', value: 1 }); idle(800); }
    for (const [name, v] of ASPECTS) step(`${device} ${name}`, () => set(fns.aspect, v));
  }
};
// from the start's clock prompt: both switches; with S-LENS, as the native lens's zoom event ends the prompt before the
// switch (E118; docs/hle-gaps/4.4.md 4.4.21)
const promptSteps = (r, { s, pl, idle, step }) => {
  idle(500);
  r.panel = s.lab.panels.at(-1)?.[1];
  step('evf', () => { pl.run_input({ type: 'switch', id: 'eye', value: 1 }); r.after = s.lab.panels.at(-1)?.[1]; idle(300); });
  if (r.steps.at(-1).error) return;
  step('tft', () => { pl.run_input({ type: 'switch', id: 'eye', value: 0 }); idle(300); });
};
async function run(mutant, steps = mainSteps, planes = false, lens = undefined) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs'), { areaFns } = await import('../src/lab/lvarea.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder, ...(lens ? { lens } : {}) });
  const { DEVICE } = await import('../src/lab/display.mjs');
  const r = { steps: [], frames: {}, planes: {} };
  try {
    pl.open_session();
    const s = pl.session;
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    const hash = (f) => createHash('sha256').update(Uint32Array.from(f[2])).digest('hex').slice(0, 16);
    // how many colours the frame's IMG1 alone has inside the 4:3 rectangle (beside it lies the backdrop, not the black
    // bank's black)
    const image = () => {
      const { channel } = DEVICE[s.device];
      s.lab.vsc.set_view(channel, 1);
      try { const { header: { width: w, height: h }, words } = s.lab.compose(s.device, false, false); return colours([w, h, words], fitted(s.device, [w, h], '4:3')); } finally { s.lab.vsc.set_view(channel, 0x3F); }
    };
    const step = (name, fn) => {
      try {
        fn();
        const f = s.frame('boundary');
        r.frames[name] = f;
        if (planes) r.planes[name] = image();
        r.steps.push({ name, device: s.device, size: [f[0], f[1]], sha: hash(f),
          attached: s.lv ? s.lab.k3_attached(s.device, s.lv.start) : null });
      } catch (e) { r.steps.push({ name, error: e.message.slice(0, 300) }); }
    };
    const set = (id, v) => { pl.run_input({ type: 'token', token: `SET:${id}=${v}` }); idle(500); };
    steps(r, { s, pl, idle, step, set, fns: areaFns(s.lab.image) });
    r.used = pl.stand_ins_in_use();
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function k3lvSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { K3 } = await import('../src/lab/display.mjs');
  if (!K3) return { checks: 1, bad: [`${MODEL}: not a kind-3 body (run with OM_EMU_MODEL=E118, E122 or E120)`], notes };
  const r = await run(undefined, mainSteps, true), p = await run(undefined, promptSteps, false, 'stand-in'), e = await run('k3-no-eye-event', promptSteps, false, 'stand-in');
  const at = (x, name) => x.steps.find((t) => t.name === name) ?? {};
  const errs = r.steps.filter((t) => t.error);
  ok(!r.error && r.panel === 10 && !errs.length, `${MODEL}: every step without an error from panel 10 (${r.panel}): ${r.error ?? J(errs)}`);
  ok(at(r, 'lv on').sha !== at(r, 'tft').sha && at(r, 'lv on').attached === true,
    `${MODEL}: live view on changes the TFT frame, the lab's IMG1 attach in the channel: ${J([at(r, 'tft'), at(r, 'lv on')])}`);
  ok(at(r, 'evf').device === 'evf' && J(at(r, 'evf').size) === J([1024, 768]) && at(r, 'evf').attached === true,
    `${MODEL}: the eye sensor switches to the EVF, 1024 x 768, the attach following: ${J(at(r, 'evf'))}`);
  ok(at(r, 'tft again').device === 'tft' && J(at(r, 'tft again').size) === J([720, 480]) && at(r, 'tft again').attached === true,
    `${MODEL}: and back to the TFT, 720 x 480, attached: ${J(at(r, 'tft again'))}`);
  ok(r.planes['tft again'] > 20 && r.planes['lv off'] === 1 && at(r, 'lv off').attached === null
    && at(r, 'evf, lv off').device === 'evf' && at(r, 'tft, lv off').device === 'tft',
    `${MODEL}: live view off takes the scene away (no attach), and the switches pass without it: the image plane's colours ${J(r.planes)}, ${J([at(r, 'lv off'), at(r, 'evf, lv off'), at(r, 'tft, lv off')])}`);
  ok(r.used?.includes('S-K3IMG') && r.used.includes('S-EYEWORD') && !r.used.includes('H-REQ'),
    `${MODEL}: S-K3IMG and S-EYEWORD listed in use, H-REQ not: ${J(r.used)}`);
  const perrs = p.steps.filter((t) => t.error);
  ok(!p.error && p.panel === 206 && !perrs.length && p.after === 10 && at(p, 'evf').device === 'evf' && at(p, 'tft').device === 'tft',
    `${MODEL}: from the start's clock prompt (panel 206) the switch ends on the shooting screen, and back: ${p.error ?? J([p.panel, p.after, p.steps])}`);
  ok(!e.error && e.panel === 206 && e.after === 206 && at(e, 'evf').device === 'evf',
    `${MODEL}, the mutant k3-no-eye-event: the prompt is not ended, the application's timer builds it again (H-PROMPTREST): ${e.error ?? J([e.panel, e.after, e.steps])}`);
  const a = await run(undefined, aspectSteps), g = await run('k3-no-img1', aspectSteps), l = await run('lv-scaled', aspectSteps);
  const aerrs = [a, g, l].flatMap((x) => [x.error, ...x.steps.map((t) => t.error)]).filter(Boolean);
  ok(!aerrs.length && a.steps.length === 2 * ASPECTS.length && a.steps.every((t) => t.attached === true && t.device === t.name.slice(0, 3)), `${MODEL}: Image Aspect on both displays, every step composes with the attach: ${J([aerrs, a.steps])}`);
  for (const d of ['tft', 'evf']) {
    const boxes = (x) => ASPECTS.map(([n]) => { const k = `${d} ${n}`; return x.frames[k] && g.frames[k] ? changedBox(x.frames[k], g.frames[k]) : null; });
    const got = boxes(a), fixed = boxes(l), want = ASPECTS.map(([n]) => fitted(d, d === 'evf' ? [1024, 768] : [720, 480], n));
    ok(J(got) === J(want), `${MODEL} ${d}: the scene fills the rectangle of each aspect ratio and nothing else: ${J(got)}, want ${J(want)}`);
    ok(fixed.every((b) => J(b) === J(d === 'evf' ? [0, 0, 1024, 768] : [0, 0, 720, 480])), `${MODEL} ${d}, the mutant lv-scaled: the whole view at every ratio: ${J(fixed)}`);
  }
  if (MODEL === 'E118') {
    const n = await run('k3-no-img1'), c = await run('k3-connect-131');
    ok(!n.error && !at(n, 'lv on').error && at(n, 'lv on').sha === at(n, 'tft').sha && at(n, 'lv on').attached === false,
      `${MODEL}, the mutant k3-no-img1: live view on leaves the TFT frame as with it off: ${n.error ?? J([at(n, 'tft'), at(n, 'lv on')])}`);
    ok(/H-CONNECT 131:/.test(at(c, 'evf').error ?? ''), `${MODEL}, the mutant k3-connect-131: H-CONNECT fails at the switch: ${J(at(c, 'evf'))}`);
  }
  notes.push(`${MODEL}: ${J(r.steps)}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await k3lvUnits();
    console.log(`S-K3IMG's facts, hand values and bodies: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await k3lvSession();
    console.log(`live view and the display switch on the kind-3 VSC: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
