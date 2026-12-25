// The display switch and the frame at idle on the bodies whose touch driver's close waits for the touch task before its
// release and sleeps in its wake (E146, E147: src/lab/play.mjs chain_sleeps, read by src/fw/facts.mjs touchWake, and
// their touch panel; src/lab/play.mjs H-CHAINREST; docs/hle-gaps/4.4.md 4.4.4, 4.4.5), in play on the process's model:
//   dispswitchSession  E146, E147 (bin/test.mjs runs each in a child with OM_EMU_MODEL): through bin/session.mjs, a
//                      session started on the TFT whose open already ends on the shooting screen with a published
//                      frame (no key, no wait), one long play token WAIT:4000 that keeps it, then the eye sensor to
//                      the EVF, a shot there (S1, S2), the eye sensor back to the TFT, a shot there, and the LV button
//                      both ways: every step passes, each shot: has its device and panel size, the EVF's frame is not
//                      the TFT's, the card holds one picture per display, H-CHAINREST is listed and nothing is poked;
//                      the same from a start on the EVF (to the TFT, a shot, back, a shot). Controls, in this
//                      process: with the touch task not run (touch off, the bodies' state until 2026-11-14) the
//                      switch to the EVF fails its re-entry check, the application's event task waiting in the touch
//                      close; without H-CHAINREST (the mutant no-chain-rest) the open ends at the power-on state
//                      (with no frame to compose, except on E147 since K-DISPVSYNC), the switch to the EVF passes and the one back to the TFT fails its
//                      re-entry check; under control camapp 3, where the switch is the application's own (play.mjs
//                      native_switch, which runs H-CHAINREST too), the touch off and the mutant leave the switch to
//                      the EVF with no output change. E143 (bin/test.mjs's process), which has neither difference:
//                      the switch both ways with a shot on each runs with no lab time of H-CHAINREST's and does not
//                      list it. On every
//                      body, in this process, under camapp 1 (the lab's own switch and S-RECVIEW's rec view; the
//                      Player's camapp '1'): LV 100 ms after S2, in its rec view (the GUI's panel 0), lands on the
//                      shooting screen, panel 10, recorded as from_recview, and LV back after END_RECVIEW keeps it;
//                      control: the mutant recview-unheld (the check before 2026-11-16) fails that switch's re-entry
//                      check (docs/ROADMAP.md, Debug API follow-ups item 7). On E143 the same under control camapp 3,
//                      its default: 100 ms after S2 the GUI's rec view screen shows its own panel (477, the native
//                      rec view), the application's own switch lands on the shooting screen, panel 10, on the EVF,
//                      and LV back keeps it
//   node emu/test/test_dispswitch.mjs              (OM_EMU_MODEL=E147 or E146 for those bodies)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const EMU = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', POWER_ON = 'SS_COMMON/ID_ST_POWER_ON';

export async function dispswitchSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = (more = {}, extra = {}) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...more }, { ...env, ...extra });
    pl.open_session();
    return pl;
  };
  // lab time as the scripted session runs it: 50 ms slices (host/session.mjs WAIT_SLICE_MS)
  const idle = (pl, ms) => { const s = pl.session, lab = s.lab; for (let t = lab.lab_time() + ms * 1e6; lab.lab_time() < t;) s.idle_slice(Math.min(t, lab.lab_time() + 50e6)); };
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message.split('\n')[0]; } };
  const press = (pl, k) => { const s = pl.session; s.key(k, 'down'); s.camapp.pump(); idle(pl, 150); s.key(k, 'up'); s.camapp.pump(); idle(pl, 600); };
  const frameOf = (pl) => { try { const [w, h] = pl.session.frame('boundary', true); return `${w}x${h}`; } catch (e) { return `error: ${e.message.split('\n')[0]}`; } };
  const size = (d) => MODEL_INFO.panels[d].join('x');

  // ---- A-TPMASK-1 (play.mjs tp_mask_check): after a switch to the TFT from the shooting state the gesture mask is the
  // one of the GUI's screen up (its record's flags: here screen 1's 0x11f1 and screen 31's 0x1f1), or the touch
  // module's start's 0x1f1 only where that start wrote after the GUI's 0x11f1 and from another task (E146 from the TFT
  // under H-TASKPSW, through bin/session.mjs below); not 0x1f1 with no GUI write before it, not 0x1f1 after a 0x11f1
  // of the same task, not any other mask, not the live view's while screen 31 is up, not any with no screen up
  {
    const { PlaySession } = await import('../src/lab/play.mjs');
    const rule = (mask, log, screen = 1, own = 0x11F1) => {
      const problems = [], fake = { lab: { sim: { u32: () => mask } }, screen_mask: () => (screen === null ? null : { screen, mask: own }) };
      const r = PlaySession.prototype.tp_mask_check.call(fake, { log, stop: () => {} }, problems);
      return problems.length ? 'refused' : r ? (r.screen ? `screen ${r.screen}` : 'race') : 'ok';
    };
    const GUI = 0x62f0f820, APP = 0x62f0f6b8;
    const got = [rule(0x11F1, [[0x1F1, APP], [0x11F1, GUI]]), rule(0x1F1, [[0x1F1, APP], [0x11F1, GUI], [0x1F1, APP]]),
      rule(0x1F1, [[0x1F1, APP], [0x1F1, APP]]), rule(0x1F1, [[0x11F1, GUI], [0x1F1, GUI]]), rule(0x40, [[0x11F1, GUI], [0x40, APP]]),
      rule(0x1F1, [[0x1F1, GUI], [0x1F1, APP]], 31, 0x1F1), rule(0x11F1, [[0x1F1, GUI], [0x11F1, GUI]], 31, 0x1F1), rule(0x1F1, [[0x1F1, GUI]], null)];
    ok(JSON.stringify(got) === JSON.stringify(['ok', 'race', 'refused', 'refused', 'refused', 'screen 31', 'refused', 'refused']), `A-TPMASK-1's rule: ${JSON.stringify(got)}`);
  }

  // ---- LV in S2's rec view (every body): the GUI's rec view screen shows no panel (0) until END_RECVIEW; the
  // application's re-entry builds the shooting screen (panel 10), which the switch takes as its screen
  // (play.mjs live_switch; docs/om1-menu-spec.md section 14). Control: the mutant recview-unheld, the check before
  // 2026-11-16, stops the session there
  // The switch's rec view rule and S-RECVIEW are camapp 1's (camapp '1'; null: the body's default, on E143 control
  // camapp 3)
  const recviewSwitch = (more = {}, camapp = '1') => {
    const pl = open({ ...(camapp ? { camapp } : {}), ...more }), s = pl.session;
    idle(pl, 1500);
    if (camapp) s.set(19, 5);                       // MODE_RECVIEW 0.5 s: 0, no rec view, on some blank stores (E144's)
    s.key('s2', 'down'); s.camapp.pump(); idle(pl, 150); s.key('s2', 'up'); s.camapp.pump(); idle(pl, 100);
    const at = { inside: s.camapp.in_recview, panel: s.lab.panels.at(-1)?.[1] };
    let rec = null;
    const e = thrown(() => { rec = s.display_input('lv'); });
    return { pl, s, at, e, rec };
  };
  {
    const { pl, s, at, e, rec } = recviewSwitch();
    ok(at.inside === true && at.panel === 0, `${MODEL}: 100 ms after S2 the rec view runs with panel 0: ${JSON.stringify(at)}`);
    const sw = rec?.switch;
    ok(e === null && rec.device === 'evf' && sw?.from_recview === true && s.lab.state() === 0x0108 && s.lab.panels.at(-1)?.[1] === 10,
      `${MODEL}: LV in the rec view lands on the shooting screen: ${e ?? `${rec.device}, from_recview ${sw?.from_recview}, 0x${s.lab.state().toString(16)} panel ${s.lab.panels.at(-1)?.[1]}`}`);
    idle(pl, 600);
    const back = thrown(() => s.display_input('lv'));
    ok(s.camapp.in_recview === false && back === null && s.device === 'tft' && s.lab.panels.at(-1)?.[1] === 10,
      `${MODEL}: after END_RECVIEW LV back to the TFT keeps panel 10: ${back ?? `${s.device} panel ${s.lab.panels.at(-1)?.[1]}, rec view ${s.camapp.in_recview}`}`);
    pl.close_session();
  }
  {
    const { pl, e } = recviewSwitch({ x_mutant: 'recview-unheld' });
    ok(e !== null && /re-entry landed on GUI state 0x0108 panel 10, not the screen the switch left \(0x0108 panel 0\)/.test(e), `${MODEL} control, recview-unheld: LV in the rec view fails its re-entry check: ${e}`);
    try { pl.close_session(); } catch { /* the session ended on the control's error */ }
  }
  // E143's default, control camapp 3: S2's rec view is the application's own, on the GUI's rec view screen with its
  // panel (477: the screen's panel word, set by 0x511fa2fb, X), and LV is the application's own switch (native), whose
  // re-entry builds the shooting screen. At the selfie start (the mutant monpins-selfie): at the normal start a blank
  // store's MODE_RECVIEW is 0 and the firmware shows no rec view (docs/hle-gaps/4.7.md 4.7.24, test_takepic.mjs)
  if (MODEL === 'E143') {
    const { pl, s, at, e, rec } = recviewSwitch({ x_mutant: 'monpins-selfie' }, null);
    const sw = rec?.switch, panel = () => s.lab.panels.at(-1)?.[1];
    ok(s.lab.state() === 0x0108 && JSON.stringify(sw?.screen) === JSON.stringify({ from: ['0x0108', 477], to: ['0x0108', 10] }) && at.panel === 477,
      `${MODEL} camapp 3: 100 ms after S2 the rec view screen shows panel 477: ${JSON.stringify({ at, screen: sw?.screen })}`);
    ok(e === null && rec.device === 'evf' && sw?.native === true && panel() === 10,
      `${MODEL} camapp 3: LV in the rec view, the application's switch, lands on the shooting screen: ${e ?? `${rec.device}, native ${sw?.native}, panel ${panel()}`}`);
    idle(pl, 600);
    const back = thrown(() => s.display_input('lv'));
    ok(back === null && s.device === 'tft' && panel() === 10, `${MODEL} camapp 3: LV back to the TFT keeps panel 10: ${back ?? `${s.device} panel ${panel()}`}`);
    pl.close_session();
  }

  // the session's touch wake as read from the image (play.mjs chain_sleeps): E146's and E147's sleep 1 ms, E143's not
  const pl0 = open(), wake = pl0.session.chain_sleeps();
  const WAKE = { E143: null, E146: { wake: 0x501EAA94, sleeps: [1] }, E147: { wake: 0x501F2667, sleeps: [1] } };
  ok(JSON.stringify(wake) === JSON.stringify(WAKE[MODEL]), `${MODEL}: chain_sleeps ${JSON.stringify(wake)}, want ${JSON.stringify(WAKE[MODEL])}`);
  if (!wake) {
    // a body with neither difference (E143): the switch both ways and a shot on each, no lab time of H-CHAINREST's
    const pl = pl0, s = pl.session;
    idle(pl, 1500);
    const toEvf = s.display_input('eye', 1), evf = frameOf(pl);
    press(pl, 's1'); press(pl, 's2'); idle(pl, 1500);
    const toTft = s.display_input('eye', 0), tft = frameOf(pl);
    press(pl, 's1'); press(pl, 's2'); idle(pl, 1500);
    ok(toEvf.device === 'evf' && evf === size('evf') && toTft.device === 'tft' && tft === size('tft'), `${MODEL}: the switch both ways: ${toEvf.device} ${evf}, ${toTft.device} ${tft}`);
    ok(s.camapp.status().card_images === 2, `${MODEL}: a picture on each display: ${s.camapp.status().card_images} image(s)`);
    ok(s.chain_rests === 0 && !toEvf.switch.chain_rest && !toTft.switch.chain_rest && !pl.stand_ins_in_use().includes('H-CHAINREST'),
      `${MODEL}: no lab time of H-CHAINREST's: ${s.chain_rests} step(s), listed ${pl.stand_ins_in_use().includes('H-CHAINREST')}`);
    pl.close_session();
    return { checks, bad };
  }
  pl0.close_session();

  // ---- through bin/session.mjs --------------------------------------------------------------------------------
  const tmp = path.join(process.env.HOME, '.cache/om-emu-tmp/test-dispswitch-' + process.pid);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const run = (name, args, tokens) => {
    const r = spawnSync(process.execPath, [path.join(EMU, 'bin/session.mjs'), '--model', MODEL, '--out', path.join(tmp, name), ...args, ...tokens], { encoding: 'utf8', timeout: 900000, maxBuffer: 1 << 26 });
    const recs = (r.stdout ?? '').trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
    return { rc: r.status, recs, sum: recs.find((x) => x.summary) ?? {}, err: (r.stderr ?? '').trim().split('\n').slice(-1)[0] ?? '', of: (t) => recs.find((x) => x.token === t) ?? {} };
  };
  const shotIs = (rec, d) => rec.ok === true && rec.device === d && rec.size?.join('x') === size(d);
  // started on the TFT: the open's frame, one long WAIT, the eye sensor both ways with a shot on each, LV both ways
  const a = run('tft', [], ['WAIT:4000', `expect:gui=${SHOOTING}`, 'shot:t0.png', 'switch:eye=1', 'shot:e1.png', 's1', 's2', 'wait:1500',
    'switch:eye=0', 'shot:t1.png', 's1', 's2', 'wait:1500', 'lv', 'shot:e2.png', 'lv', 'shot:t2.png', 'card-ls']);
  ok(a.rc === 0 && a.sum.ok === true && a.sum.pokes?.length === 0, `${MODEL} from the TFT: rc ${a.rc}, ${a.err.slice(0, 400)}`);
  const first = a.of('open'), long = a.of('WAIT:4000');
  ok(first.gui === SHOOTING && typeof first.frame === 'string', `${MODEL}: the open ends on the shooting screen with a published TFT frame: gui ${first.gui}, frame ${first.frame}`);
  ok(long.ok === true && long.gui === SHOOTING && typeof long.frame === 'string' && !long.frame_error, `${MODEL}: one long WAIT:4000 keeps the TFT's frame: gui ${long.gui}, frame ${long.frame}, ${long.frame_error ?? 'no frame error'}`);
  ok(shotIs(a.of('shot:t0.png'), 'tft') && shotIs(a.of('shot:e1.png'), 'evf') && shotIs(a.of('shot:t1.png'), 'tft') && shotIs(a.of('shot:e2.png'), 'evf') && shotIs(a.of('shot:t2.png'), 'tft'),
    `${MODEL}: each shot: has its device and size: ${['t0', 'e1', 't1', 'e2', 't2'].map((n) => { const x = a.of(`shot:${n}.png`); return `${n} ${x.device} ${x.size?.join('x')}`; }).join(', ')}`);
  ok(a.of('shot:e1.png').frame !== a.of('shot:t0.png').frame && a.of('switch:eye=1').gui === SHOOTING && a.of('switch:eye=0').gui === SHOOTING,
    `${MODEL}: the EVF's frame is not the TFT's, both on the shooting screen: ${a.of('shot:t0.png').frame} ${a.of('shot:e1.png').frame} ${a.of('switch:eye=1').gui} ${a.of('switch:eye=0').gui}`);
  const pictures = (r) => (r.of('card-ls').card ?? []).filter((f) => /\.JPG$/.test(f.path)).length;
  ok(pictures(a) === 2, `${MODEL}: a picture on each display: ${JSON.stringify(a.of('card-ls').card)}`);
  ok(a.sum.stand_ins?.includes('H-CHAINREST') && a.sum.stand_ins?.includes('H-CONNECT'), `${MODEL}: H-CHAINREST and H-CONNECT listed: ${a.sum.stand_ins?.filter((x) => /CHAIN|CONNECT|SWITCH/.test(x))}`);
  // started on the EVF: to the TFT, a shot, back, a shot
  const b = run('evf', ['--device', 'evf'], ['wait:1500', 'switch:eye=0', 'shot:t1.png', 's1', 's2', 'wait:1500', 'switch:eye=1', 'shot:e1.png', 's1', 's2', 'wait:1500', 'card-ls']);
  ok(b.rc === 0 && b.sum.ok === true && shotIs(b.of('shot:t1.png'), 'tft') && shotIs(b.of('shot:e1.png'), 'evf') && pictures(b) === 2,
    `${MODEL} from the EVF: rc ${b.rc}, t1 ${b.of('shot:t1.png').device} ${b.of('shot:t1.png').size?.join('x')}, e1 ${b.of('shot:e1.png').device}, ${pictures(b)} picture(s), ${b.err.slice(0, 400)}`);
  fs.rmSync(tmp, { recursive: true, force: true });

  // ---- controls -------------------------------------------------------------------------------------------------
  // the touch task not run (the bodies' state until 2026-11-14): the application's output change closes the panel, and
  // the close waits for the touch task
  // (under control camapp 3 the switch is the application's own, play.mjs native_switch, and the same wait leaves it
  // with no output change)
  {
    const pl = open({ touch: 'off' }), native = !!pl.session.camapp?.native_tra;
    idle(pl, 1500);
    const e = thrown(() => pl.session.display_input('eye', 1));
    ok(e !== null && (native ? /made no output change/ : /re-entry landed on GUI state/).test(e) && /touch task does not run/.test(e), `${MODEL} control, touch off: the switch to the EVF fails its ${native ? 'output change' : 're-entry'} check: ${e}`);
    try { pl.close_session(); } catch { /* the session ended on the control's error */ }
  }
  // H-CHAINREST not run: the start ends before the GUI's first screen, the switch to the TFT before the re-entry; under
  // control camapp 3 the application's own switch to the EVF before its output change (its event task in the touch
  // driver's wake, X: E146's 0x501eaad4, the 1 ms sleep's return)
  {
    const pl = open({ x_mutant: 'no-chain-rest' }, { power_later: 'off' }), s = pl.session, native = !!s.camapp?.native_tra;
    const at = s.lab.state_names.get(s.lab.state()), f0 = frameOf(pl);
    // (the frame there: none to compose with the vsync stand-in's wait; on E147 since K-DISPVSYNC the start's settles
    // run the DISPLAY task past its frame waits and a power-on frame composes, X, so only the state is checked. Without
    // the power manager's later inits, H-PWRLATER: with them and the IO expanders' tasks E146's start gives the GUI the
    // lab time H-CHAINREST gives and ends at the shooting screen, X)
    ok(at === POWER_ON, `${MODEL} control, no chain rest: the open ends at ${at} with ${f0.slice(0, 120)}`);
    idle(pl, 1500);
    const up = thrown(() => s.display_input('eye', 1));
    idle(pl, 600);
    const down = thrown(() => s.display_input('eye', 0));
    if (native) ok(up !== null && /made no output change/.test(up) && /no-chain-rest/.test(up), `${MODEL} control, no chain rest: to the EVF: ${up ?? 'passes'}`);
    else ok(up === null && down !== null && /re-entry landed on GUI state/.test(down), `${MODEL} control, no chain rest: to the EVF ${up ?? 'passes'}, back to the TFT: ${down}`);
    try { pl.close_session(); } catch { /* the session ended on the control's error */ }
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fs.mkdirSync(path.join(EMU, 'out'), { recursive: true });
  const r = await dispswitchSession();
  const { MODEL } = await import('../src/fw/model.mjs');
  console.log(`display switch and idle frame (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
