// The power manager's later inits at the play bring-up (src/lab/power.mjs laterInits, H-PWRLATER, by default since
// 2026-12-24; docs/hle-gaps/4.7.md 4.7.16, 4.7.62) and the battery they check (S-BATTERY, src/lab/play.mjs):
//   pwrLaterSession  (firmware; the sub-CPU's own firmware, OM_EMU_SCPU=native's) E143's start: both inits (fact
//                  power.later: 0x50044ed7, 0x50044f7d) return with PWR_MAIN waiting and no errlog, the first sends the
//                  start's 0x14 {0, 1, 0, 3, 0} and the second the battery check's 0x11 {0, 0, 0, 0}, A and C read 1,
//                  the player reports H-PWRLATER, and the start reaches the shooting screen (GUI 0x0108) with the frame
//                  and lab time of the same start with OM_POWER_LATER=off (no H-PWRLATER there); in the next second the
//                  sub-CPU answers 0x11 through the poll with its 57-byte message (no pack: result 1) and the MN sends
//                  0x14 {0, 1, 0, 1, 0}; then with S-SCPUDEV (4.7.19) and a pack that does not answer the same frames, its
//                  start with the inits ends on the control's own frame boundary (a frame later before the eye
//                  sensor's driver ran at the start, 4.7.70)
//   batterySession   (firmware; the body of OM_EMU_MODEL: E143, E146 or E147) the level the application reads (E143
//                  0x5041fe53) after the start, and after a voltage check (event 7 to the power manager): the default
//                  full pack 111; 5 percent 101, which the voltage check keeps; the controls: a silent pack 0, then 100
//                  by the voltage; an empty battery 0, then 1; and without the later inits 0. Then two shots, each with
//                  MENU after it: the MN writes the pack's count of shots (0x11 kind 3), 1 and then 2 (docs/hle-gaps/
//                  4.7.md 4.7.62); the control, a pack that does not answer: none
//   sleepRuleUnits   (no firmware) whose sleeps are the lab clock's (src/lab/menu.mjs sleeps_on_lab_clock): in a step's
//                  call the lab task's own, DISPLAY's and CHANGE's (one the EVF creates too), not those of a kernel task that woke inside it, which
//                  would never block and starve PER_SCPU under the later init; in a settle, in a display run on a harness
//                  stack and without K-DISPTASK as before; the control, the step's count alone, keeps it on the lab clock
//   node emu/test/test_pwrlater.mjs [battery]   (exit 1 on a failure)
import { createHash } from 'node:crypto';

const GUI_SHOOTING = '0x0108';
const START_14 = '0001000300', CHECK_11 = '00000000';   // the frames' data (4.7.6: {0, inserted 0, inserted 1, recommend 0, recommend 1}; {0, slot, kind, 0})
// the sub-CPU's answer to CHECK_11 with no pack (4.7.19: its poll reply, the message 0x11 of 57 bytes, X) and the MN's 0x14 after it
const BAT_ANSWER = '3b11' + '000000013301' + '00'.repeat(51), RECOMMEND_14 = '0001000100';
// each body's battery level getter and the power manager's event function (E143 0x5041fe53, 0x50043f55; notation), and the
// event of the voltage check
const BATTERY_AT = { E143: [0x5041FE53, 0x50043F55], E146: [0x5041B680, 0x50044B5C], E147: [0x504297D5, 0x50044ADB] }, VOLTAGE_CHECK = 7;

// the two options read from the environment: a value that is not theirs is refused
export async function optionUnits() {
  const { powerLater, noStorage } = await import('../src/lab/play.mjs'), { ValueError } = await import('../src/lab/errors.mjs');
  const rows = [[() => powerLater({}, { power_later: 'on' }), 'on'], [() => powerLater({}, { power_later: 'off' }), 'off'], [() => powerLater({ power_later: 'off' }, { power_later: 'on' }), 'off'],
    [() => powerLater({}, { power_later: null }), null], ...['0', 'OFF', 'no', ''].map((v) => [() => powerLater({}, { power_later: v }), ValueError]),
    ...['1', 'on', true].map((v) => [() => noStorage({ no_storage: v }), true]), ...['0', 'off', '', false, null].map((v) => [() => noStorage({ no_storage: v }), false]), [() => noStorage({ no_storage: 'no' }), ValueError]];
  const bad = [];
  for (const [f, want] of rows) {
    let got;
    try { got = f(); } catch (e) { got = e instanceof ValueError ? ValueError : e.message; }
    if (got !== want) bad.push(`${f}: ${got?.name ?? got}, want ${want?.name ?? want}`);
  }
  return { checks: rows.length, bad, skipped: [] };
}

export async function sleepRuleUnits() {
  const { MenuLab } = await import('../src/lab/menu.mjs');
  const bad = [], P = MenuLab.prototype, LAB = 1, DISP = 2, CHANGE = 3, OTHER = 59;
  // a lab with the task `cur` running in a step (display_runs 1) of the kind given
  const lab = (cur, more = {}) => ({ __proto__: P, call_depth: 1, depth: 0, run_task: null, display_runs: 1,
    lt: { tid: LAB, tcb: (t) => 0x1000 + t, current: () => 0x1000 + cur, settling: false, time_mode: true },
    display_task: { running: () => cur === DISP, sleeping: () => false }, change_task: { running: () => cur === CHANGE }, ...more });
  const settle = { lt: { ...lab(OTHER).lt, settling: true } }, start = { lt: { ...lab(OTHER).lt, time_mode: false } };
  const rows = [['the lab task in its call', lab(LAB), true], ['DISPLAY in it', lab(DISP), true], ['CHANGE in it', lab(CHANGE), true],
    ['another task in it', lab(OTHER), false], ['the CHANGE task an EVF creates in it', lab(OTHER, { created_change_runs: () => true }), true], ['another task in a settle', lab(OTHER, settle), true], ['before the time mode', lab(OTHER, start), true],
    ['a run on a harness stack', lab(OTHER, { depth: 1 }), true], ['without K-DISPTASK', lab(OTHER, { display_task: null }), true], ['no step, no call', lab(OTHER, { display_runs: 0, call_depth: 0 }), false]];
  for (const [what, l, want] of rows) if (l.sleeps_on_lab_clock() !== want) bad.push(`${what}: ${want ? 'natively' : 'on the lab clock'}`);
  if (lab(OTHER, { preempts_lab_call: () => false }).sleeps_on_lab_clock() !== true) bad.push('control, the step\'s count alone: natively');
  return { checks: rows.length + 1, bad, skipped: [] };
}

export async function pwrLaterSession() {
  const bad = [], skipped = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { loadImage, loadBlock, loadNand, loadScpuImage } = await import('../checks/lib/env.mjs');
  const { ScpuM4 } = await import('../src/lab/scpum4.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { DEVICE } = await import('../src/lab/display.mjs');
  const { MODEL, MODEL_INFO, fact } = await import('../src/fw/model.mjs');
  const { POWER_LATER_E143 } = await import('../src/fw/facts.mjs');
  if (MODEL !== 'E143') { skipped.push(`${MODEL}: this part is E143's (batterySession is every body's)`); return { checks, bad, skipped }; }
  if (!MODEL_INFO.scpu_lle) { skipped.push(`${MODEL} gives no SCPU image`); return { checks, bad, skipped }; }
  let scpuImage;
  try { scpuImage = loadScpuImage(); } catch (e) { skipped.push(`${MODEL}: ${e.message}`); return { checks, bad, skipped }; }
  const base = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  const f = fact('power.later', POWER_LATER_E143), was = process.env.OM_POWER_LATER;
  const open = (later, scpu) => {
    if (later) delete process.env.OM_POWER_LATER; else process.env.OM_POWER_LATER = 'off';
    const pl = new Player(args, { ...base, battery: 'silent', ...(scpu === 'native' ? { scpu: 'native', scpuImage, ScpuM4 } : { scpu: 'off' }) });
    try { pl.open_session(); return { pl }; } catch (e) { try { pl.close_session(); } catch { /* never opened */ } return { pl, error: e }; }
  };
  // the start's end: GUI, the published frame's sha16 and the lab time
  const end = (pl) => ({ gui: pl.session.status().gui, frame: pl.frame?.[3] ?? null, lab: pl.session.lab.lab_time(), used: pl.stand_ins_in_use() });
  const same = (a, b) => a && b && a.gui === b.gui && a.frame === b.frame && a.lab === b.lab;
  // the frames from b's end to a's: a start ends at a frame's boundary, so a whole number, to the ns
  const frames_after = (a, b, pl) => { const ch = pl.session.lab.vsc.channel(DEVICE.tft.channel); return (a.lab - b.lab) / (ch.length * ch.line_ns); };
  const show = (x) => (x ? `GUI ${x.gui} frame ${x.frame} lab ${x.lab}` : 'none');
  try {
    // the control: the start without the later inits
    const c = open(false, 'native');
    ok(!c.error, `${MODEL}: the start without the later inits: ${c.error?.message.split('\n')[0]}`);
    const control = c.error ? null : end(c.pl);
    if (!c.error) c.pl.close_session();
    ok(control?.gui === GUI_SHOOTING && control.frame && !control.used.includes('H-PWRLATER'), `${MODEL}: the control reaches the shooting screen without H-PWRLATER: ${show(control)}`);
    let answer = null;
    // the default with the sub-CPU's own firmware
    const r = open(true, 'native');
    ok(!r.error, `${MODEL}: the start with H-PWRLATER: ${r.error?.message.split('\n')[0]}`);
    if (!r.error) {
      const s = r.pl.session, lab = s.lab, later = s.power_manager?.later ?? [];
      const hex = (v) => '0x' + (v >>> 0).toString(16);
      ok(later.length === 2 && later[0].init === hex(f.early) && later[1].init === hex(f.late), `${MODEL}: both later inits ran, ${hex(f.early)} then ${hex(f.late)}: ${JSON.stringify(later.map((x) => x.init))}`);
      ok(later.every((x) => x.state === 4 && !x.errlog.length), `${MODEL}: PWR_MAIN waiting after each, no errlog: ${JSON.stringify(later.map((x) => [x.state, x.errlog]))}`);
      const frames = later.map((x) => x.frames.map((y) => `${y.cmd} ${y.data}`).join(','));
      ok(frames[0] === `0x14 ${START_14}` && frames[1] === `0x11 ${CHECK_11}`, `${MODEL}: the first sends 0x14 ${START_14}, the second 0x11 ${CHECK_11}: ${JSON.stringify(frames)}`);
      ok(lab.sim.read(f.a, 1)[0] === 1 && lab.sim.read(f.c, 1)[0] === 1, `${MODEL}: A and C set by ${hex(f.late)}`);
      ok(r.pl.stand_ins_in_use().includes('H-PWRLATER'), `${MODEL}: H-PWRLATER reported`);
      const e = end(r.pl);
      ok(same(e, control), `${MODEL}: the start reaches the shooting screen with H-PWRLATER, as the control: ${show(e)} (control ${show(control)})`);
      // the sub-CPU's answer: its poll and the MN's 0x14 that follows, within a second of lab time
      const n0 = lab.scpu_dev.frames.length;
      for (let t = lab.lab_time(), k = 1; k <= 20; k++) s.idle_slice(t + k * 50e6);
      const after = lab.scpu_dev.frames.slice(n0).map((y) => `${y.cmd} ${y.data} ${y.reply}`);
      answer = after[0]?.split(' ')[2] ?? null;
      ok(after.length === 2 && after[0] === `0x8f  ${BAT_ANSWER}` && after[1] === `0x14 ${RECOMMEND_14} null`,
        `${MODEL}: the sub-CPU answers 0x11 with {0, 0, 0, 1, 0x33, 1, 51 zeros} through the poll, then the MN sends 0x14 ${RECOMMEND_14}: ${JSON.stringify(after)}`);
      r.pl.close_session();
    }
    // S-SCPUDEV: its start without the later inits, and with it both inits, the 0x11 answered as the image answers it
    const dc = open(false, 'off');
    ok(!dc.error, `${MODEL}: S-SCPUDEV's start without the later inits: ${dc.error?.message.split('\n')[0]}`);
    const dcontrol = dc.error ? null : end(dc.pl);
    if (!dc.error) dc.pl.close_session();
    ok(same(dcontrol, control), `${MODEL}: S-SCPUDEV's start as the sub-CPU's own: ${show(dcontrol)}`);
    const d = open(true, 'off');
    ok(!d.error, `${MODEL}: S-SCPUDEV's start with H-PWRLATER: ${d.error?.message.split('\n')[0]}`);
    if (!d.error) {
      const s = d.pl.session, lab = s.lab, later = s.power_manager?.later ?? [];
      const frames = later.map((x) => x.frames.map((y) => `${y.cmd} ${y.data}${y.reply ? ` ${y.reply}` : ''}`));
      ok(later.length === 2 && later.every((x) => x.state === 4 && !x.errlog.length), `${MODEL}: S-SCPUDEV: both inits ran, PWR_MAIN waiting, no errlog: ${JSON.stringify(later.map((x) => [x.init, x.state, x.errlog]))}`);
      ok(JSON.stringify(frames) === JSON.stringify([[`0x14 ${START_14}`], [`0x11 ${CHECK_11}`, `0x8f  ${BAT_ANSWER}`, `0x14 ${RECOMMEND_14}`]]) && answer === BAT_ANSWER,
        `${MODEL}: S-SCPUDEV: the second init's 0x11, the poll with the image's answer, the 0x14 that follows: ${JSON.stringify(frames)}`);
      ok(lab.sim.read(f.a, 1)[0] === 1 && lab.sim.read(f.c, 1)[0] === 1 && d.pl.stand_ins_in_use().includes('H-PWRLATER'), `${MODEL}: S-SCPUDEV: A and C set, H-PWRLATER reported`);
      // both inits take 2.5 ms of lab time with S-SCPUDEV (3279.128 to 3281.657 ms), and the application starts that much
      // later, which ends on the control's frame boundary. A frame's start fell in between, and the start ended a frame later,
      // from the sound IC's longer list (docs/hle-gaps/4.5.md 4.5.9) until the eye sensor's driver ran at the start (4.7.70; X)
      const e = end(d.pl), n = frames_after(e, control, d.pl);
      ok(e.gui === control?.gui && e.frame === control.frame && n === 0, `${MODEL}: S-SCPUDEV: the start with H-PWRLATER reaches the shooting screen as the control, on the same frame's boundary: ${show(e)}, ${n} frame(s) after (control ${show(control)})`);
      d.pl.close_session();
    }
  } finally {
    if (was === undefined) delete process.env.OM_POWER_LATER; else process.env.OM_POWER_LATER = was;
  }
  return { checks, bad, skipped };
}

export async function batterySession() {
  const bad = [];
  let checks = 0;
  const { loadImage, loadBlock, loadNand } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${MODEL}: ${what}`); };
  const [getter, event] = BATTERY_AT[MODEL], was = process.env.OM_POWER_LATER;
  const base = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const args = { ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true };
  // [the level at the start, after a voltage check]; later false: OM_POWER_LATER=off
  const levels = (battery, later = true) => {
    if (later) delete process.env.OM_POWER_LATER; else process.env.OM_POWER_LATER = 'off';
    const pl = new Player(args, { ...base, scpu: 'off', ...(battery === undefined ? {} : { battery }) });
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, level = () => lab.call(getter, null, null, null, 200000).d0 & 0xFFFF, out = [level()];
      out.push(pl.stand_ins_in_use().includes('S-BATTERY'));
      if (later) {
        lab.call(event, { d0: VOLTAGE_CHECK, a0: getter }, null, null, 2000000);
        s.settle('the test\'s voltage check');
        for (let t = lab.lab_time(), k = 1; k <= 20; k++) s.idle_slice(t + k * 50e6);
        out.push(level());
      }
      return out;
    } catch (e) { return [e.message.split('\n')[0]]; } finally { pl.close_session(); }
  };
  try {
    for (const [battery, later, want, what] of [
      [undefined, true, [111, true, 111], 'the default, a full pack'], ['5', true, [101, true, 101], '5 percent, kept by the voltage check'],
      ['silent', true, [0, true, 100], 'a pack that does not answer: the voltage\'s 100'], ['empty', true, [0, false, 1], 'control: no pack and no voltage: 1'],
      [undefined, false, [0, false], 'control: without the later inits']]) {
      const got = levels(battery, later);
      ok(JSON.stringify(got) === JSON.stringify(want), `${what}: the level at the start, S-BATTERY listed${later ? ', the level after a voltage check' : ''}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`);
    }
    delete process.env.OM_POWER_LATER;
    for (const battery of [undefined, 'silent']) {
      const pl = new Player(args, { ...base, scpu: 'off', ...(battery ? { battery } : {}) });
      let said = '';
      try {
        pl.open_session();
        const s = pl.session, lab = s.lab, n0 = lab.scpu_dev.frames.length, screens = [];
        const wait = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
        for (const id of ['s2', 'menu', 'menu', 's2', 'menu', 'menu']) {
          for (const action of ['down', 'up']) { pl.run_input({ type: 'key', id, action }); s.camapp?.pump(); wait(300); }
          if (id === 'menu') screens.push(s.screen());
        }
        const frames = lab.scpu_dev.frames.slice(n0), at = frames.flatMap((f, i) => (f.cmd === '0x11' && /^00000[34]/.test(f.data) ? [i] : []));
        said = `${JSON.stringify(at.map((i) => [frames[i].data, frames[i + 1]?.reply]))}, the screens ${screens}, the pack's count ${lab.scpu_dev.batteryCount}`;
        ok(battery ? !at.length && lab.scpu_dev.batteryCount === 0
          : JSON.stringify(at.map((i) => [frames[i].data, frames[i + 1]?.reply])) === JSON.stringify([['000003000100', '0a110000030102000100'], ['000003000200', '0a110000030102000200']]) && lab.scpu_dev.batteryCount === 2, `two shots, ${battery ?? 'a full pack'}: ${said}`);
        ok(screens.join() === 'menu,shooting,menu,shooting', `two shots, ${battery ?? 'a full pack'}: ${said}`);
      } catch (e) { ok(false, `two shots, ${battery ?? 'a full pack'}: ${e.message.split('\n')[0]}`); } finally { pl.close_session(); }
    }
  } finally {
    if (was === undefined) delete process.env.OM_POWER_LATER; else process.env.OM_POWER_LATER = was;
  }
  return { checks, bad, skipped: [] };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let failed = 0;
  for (const [name, f] of [['the sleeps in a lab call', sleepRuleUnits], ['the options', optionUnits], ['the power manager\'s later inits', pwrLaterSession], ['the battery', batterySession]].slice(process.argv[2] === 'battery' ? 3 : 0)) {
    const { checks, bad, skipped } = await f();
    for (const b of bad) console.log(`   FAIL ${b}`);
    for (const x of skipped) console.log(`SKIPPED ${x}`);
    console.log(`${name}: ${checks - bad.length}/${checks} checks`);
    failed += bad.length + skipped.length;
  }
  process.exit(failed ? 1 : 0);
}
