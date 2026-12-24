// The display switch in playback (docs/hle-gaps/4.9.md 4.9.10; src/lab/play.mjs live_switch, native_switch, connect).
//   eyeplaySession  one body with an EVF (OM_EMU_MODEL), a card with two pictures taken in the session:
//     playback      PLAY, the eye to the EVF, LEFT, RIGHT, the eye back, INFO, LV, LV, PLAY: the same playback screen on
//                   the other display and, back on the TFT, the frame it had there. On E118 the application itself ends
//                   playback at the eye (its monitor position's rule): the shooting screen on the EVF, and PLAY again
//                   there. Controls: sequence-reader-2 on E143, play-rpc-refused and play-unfinished on
//                   the other bodies, app-return-unheld on E118
//   node emu/test/test_eyeplay.mjs      (OM_EMU_MODEL=E144 ... for another body's session)
const J = JSON.stringify;
export const EYEPLAY_BODIES = ['E143', 'E146', 'E147', 'E148', 'E144', 'E139', 'E134', 'E137', 'E125', 'E140', 'E130', 'E122', 'E120', 'E118'];
const NATIVE = ['E143', 'E146', 'E147'];
// the bodies whose application ends playback at the eye sensor's event (docs/hle-gaps/4.9.md 4.9.10)
const ENDS_PLAYBACK = ['E118'];

async function open(more = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...more },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const press = (id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(100); pl.run_input({ type: 'key', id, action: 'up' }); idle(700); };
  const eye = (value) => { const r = pl.run_input({ type: 'switch', id: 'eye', value }); idle(700); return r.switch; };
  const lv = () => { const r = pl.run_input({ type: 'key', id: 'lv', action: 'down' }); idle(700); return r.switch; };
  const look = () => { const f = s.frame('boundary'); return { device: s.device, size: [f[0], f[1]], state: lab.state(), panel: lab.panels.at(-1)?.[1], sha: createHash('sha256').update(Uint32Array.from(f[2])).digest('hex').slice(0, 16) }; };
  // a screen's frames over 2 s: the detail screen's alternate (E143's two, with no switch)
  const phases = () => { const all = new Set(); for (let i = 0; i < 20; i++) { idle(100); all.add(look().sha); } return [...all].sort().join(' '); };
  // past the clock prompt, and two pictures on the card
  const photos = () => { idle(1000); for (const k of ['s1', 's2', 's2']) press(k); idle(700); };
  return { pl, s, lab, idle, press, eye, lv, look, phases, photos };
}
const close = (o) => { try { o.pl.close_session(); } catch { /* closed */ } };
const message = (f) => { try { f(); return null; } catch (e) { return `${e.constructor.name}: ${e.message}`.slice(0, 400); } };

async function playback(ok, MODEL, panels) {
  const o = await open(), at = [], blink = [], ends = ENDS_PLAYBACK.includes(MODEL), rec = [];
  const err = message(() => {
    const step = (name, f) => { const r = f(); if (r !== undefined) rec.push(r); at.push([name, o.look()]); };
    o.photos();
    step('shooting', () => {});
    step('play', () => o.press('play'));
    step('evf', () => o.eye(1));
    if (ends) step('evf play', () => o.press('play'));
    step('evf left', () => o.press('left'));
    step('evf right', () => o.press('right'));
    step('tft', () => o.eye(0));
    step('info', () => o.press('info'));
    if (!ends) {
      blink.push(o.phases());
      step('info lv', o.lv);
      step('info lv lv', o.lv);
      blink.push(o.phases());
    }
    step('out', () => o.press('play'));
  });
  const s = Object.fromEntries(at), same = (a, b) => a && b && a.state === b.state && a.panel === b.panel;
  const dev = (l, d) => l?.device === d && J(l.size) === J(panels[d]);
  const evf = ends ? s['evf play'] : s.evf, all = err ?? J(at);
  ok(err === null && dev(s.play, 'tft') && !same(s.play, s.shooting), `${MODEL}: PLAY on the TFT leaves the shooting screen: ${all}`);
  if (ends) ok(dev(s.evf, 'evf') && s.evf.state === 0x0108 && s.evf.panel === 10 && rec[0]?.app_return === true, `${MODEL}: the application ends playback at the eye, the shooting screen on the EVF: ${all}`);
  ok(dev(evf, 'evf') && same(evf, s.play) && evf.sha !== s.play.sha, `${MODEL}: the same playback screen on the EVF: ${all}`);
  ok(dev(s['evf left'], 'evf') && same(s['evf left'], s.play) && s['evf left'].sha !== evf?.sha && s['evf right']?.sha === evf?.sha, `${MODEL}: LEFT shows the other picture there and RIGHT the first again: ${all}`);
  ok(dev(s.tft, 'tft') && same(s.tft, s.play) && s.tft.sha === s.play?.sha, `${MODEL}: back on the TFT, playback with the frame it had: ${all}`);
  ok(s.info !== undefined && s.info.sha !== s.tft?.sha && blink[0] === blink[1] && (ends || (dev(s['info lv'], 'evf') && same(s['info lv'], s.info) && dev(s['info lv lv'], 'tft') && same(s['info lv lv'], s.info))),
    `${MODEL}: INFO's screen, over LV to the EVF and back, its frames the same: ${J(blink)} ${all}`);
  ok(s.out !== undefined && dev(s.out, 'tft') && same(s.out, s.shooting), `${MODEL}: PLAY ends on the shooting screen: ${all}`);
  close(o);
}
// E146 and E147 do not reach the reader at this switch (X), so the control has nothing to change there
const PLAY_CONTROLS = (m) => (m === 'E143' ? [['sequence-reader-2', /module 9 read from/]] : NATIVE.includes(m) ? []
  : ENDS_PLAYBACK.includes(m) ? [['app-return-unheld', /re-entry landed on GUI state 0x0108 panel 10, not the screen the switch left \(0x0608 panel 33\)/]]
    : [['play-rpc-refused', /RPC/], ['play-unfinished', /re-entry landed on GUI state 0x0106 /]]);

export async function eyeplaySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL, MODEL_INFO } = await import('../src/fw/model.mjs');
  if (!EYEPLAY_BODIES.includes(MODEL)) return { checks: 1, bad: [`${MODEL}: not a body of this test (${EYEPLAY_BODIES.join(', ')})`] };
  await playback(ok, MODEL, MODEL_INFO.panels);
  for (const [mutant, stop] of PLAY_CONTROLS(MODEL)) {
    const o = await open({ x_mutant: mutant });
    const m = message(() => { o.photos(); o.press('play'); o.eye(1); });
    ok(stop.test(m ?? ''), `${MODEL}, the mutant ${mutant}: the switch in playback stops: ${m}`);
    close(o);
  }
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await eyeplaySession();
  console.log(`the display switch in playback: ${s.checks - s.bad.length}/${s.checks}`);
  s.bad.forEach((x) => console.log('  ', x));
  process.exitCode = s.bad.length ? 1 : 0;
}
