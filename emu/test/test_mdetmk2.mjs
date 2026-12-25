// Subject detection on E146 and E147 (docs/hle-gaps/4.6.md 4.6.31): a default session on the process's model with
// S-SCENE's rider held still. The control panel's dial takes the setting through every kind, HUMAN among them, and OFF,
// each a request TAKE makes and MDET answers on core 3 (mdet_dl_start, mdet_dl_change_mode, mdet_dl_end); at
// MOTOR_SPORTS MDET's frame is drawn on the rider; a button whose function is the setting turns it off and on; S1, S2
// and MENU work after it. The control: the same session without the mdet and subject facts, so with MDET's tasks not
// started, as before 4.6.31: the panel's first step leaves HIGHLEVEL_MAIN waiting for TAKE's answer.
//   OM_EMU_MODEL=E146 node emu/test/test_mdetmk2.mjs     (or E147; no other body)
// The button: E147 has no front buttons, its exposure compensation button takes the function
const BUTTONS = { E146: ['front1', 571], E147: ['exp', 47] };
const SHOOTING = 0x0108, PANEL = 0x0403, KINDS = 6;

export async function mdetMk2Session() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { riderScene, onPanel, edgeCoverBy } = await import('./test_subject.mjs');
  const { blockedText } = await import('../src/lab/appwait.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const { SENSOR_FRAME } = await import('../src/lab/lvarea.mjs');
  if (!Object.hasOwn(BUTTONS, MODEL)) throw new Error(`test_mdetmk2: ${MODEL} is not E146 or E147`);
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const SETTING = settingNames(MODEL).id('MODE_SUBJECT_DETECT'), [button, buttonId] = BUTTONS[MODEL];
  const GREY = (128 << 16) | (128 << 8) | 170;                    // DISP_FRAME's colour 3 (test_subject.mjs)

  // a session with the rider on the live view, the button's function set, the date prompt gone and the panel's
  // subject-detection item under the dial; fn({pl, s, m, idle, go, press, dial})
  const run = async (what, facts, fn) => {
    const F = FACTS[MODEL], kept = { mdet: F.mdet, subject: F.subject };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, card: 'off', nvram: 'off' }, env);
    try {
      if (!facts) { delete F.mdet; delete F.subject; }
      try { pl.open_session(); } finally { Object.assign(F, kept); }
      const s = pl.session, lab = s.lab;
      const idle = (ms) => s.idle_slice(lab.lab_time() + ms * 1e6);
      const go = (inp) => {
        pl.apply({ ...inp, seq: ++pl.input_seq, t_wall: pl.wall() });
        if (pl.phase === 'error') throw pl.error;
        if (pl.input_error) throw new Error(pl.input_error);
      };
      const press = (id, ms = 400) => { go({ type: 'key', id, action: 'down' }); idle(150); go({ type: 'key', id, action: 'up' }); idle(ms); };
      const dial = () => { go({ type: 'dial', id: 'main', detents: 1 }); idle(300); };
      s.scene_input({ liveview: true, preset: 'moving', layer: { index: 1, speed: 0 } });
      idle(700);
      s.step(`SET:${buttonId}=${SETTING}`);
      press('s1');
      press('ok', 700);
      ok(lab.state() === PANEL, `${what}: OK opens the control panel: GUI 0x${lab.state().toString(16)}`);
      press('right'); press('down');
      await fn({ pl, s, lab, m: s.camapp.mdet, idle, press, dial });
    } catch (e) { ok(false, `${what}: ${e.stack.slice(0, 900)}`); }
    try { pl.close_session(); } catch { /* closed */ }
  };

  await run(`${MODEL}`, true, ({ pl, s, lab, m, idle, press, dial }) => {
    const value = () => s.camapp.subject.kind(), asked = () => m.requests.filter(([n]) => n !== 'offer').map((r) => r.join(' '));
    const [rider] = SC.subjectsAt(riderScene(0), 0, SENSOR_FRAME[1] / SENSOR_FRAME[0]), box = onPanel(rider.box, 'tft');
    const cover = () => {
      const [w, h, words] = s.frame('boundary', false);
      return edgeCoverBy((x, y) => x >= 0 && y >= 0 && x < w && y < h && words[y * w + x] === GREY, box);
    };
    const fmt = (c) => c.map((v) => v.toFixed(2)).join(' ');
    // the panel's dial: the item goes HUMAN, 1..5, OFF and round again
    const seen = [];
    for (let i = 0; i < 9; i++) { dial(); seen.push([value(), m.kind]); }
    ok(JSON.stringify(seen) === '[[6,6],[1,1],[2,2],[3,3],[4,4],[5,5],[0,null],[6,6],[1,1]]', `the panel's dial: [the setting, MDET's kind] at each step: ${JSON.stringify(seen)}`);
    ok(asked().join() === 'start 6,change_mode 1,change_mode 2,change_mode 3,change_mode 4,change_mode 5,end 0,start 6,change_mode 1',
      `TAKE's requests to MDET: ${asked().join()}`);
    ok(m.native && m.f.kinds === KINDS && m.loads.join() === '5,0,1,2,3,4,5,0', `MDET on core 3 loads each kind's learning item: ${m.loads.join()}`);
    // MOTOR_SPORTS on the shooting screen: the frame on the rider
    press('s1');
    ok(lab.state() === SHOOTING, `S1 leaves the panel: GUI 0x${lab.state().toString(16)}`);
    // S-TAKEMDET offers a frame at most once per slice; MDET registers a track at its seventh run, and the frame drawn
    // then is in DISP_FRAME's other buffer until the next (docs/om1-subject-spec.md 5.4, 5.5)
    const offers = (n) => { for (let i = 0; i < n; i++) idle(70); };
    offers(12);
    const sub = s.camapp.status().subject, on = cover();
    ok(m.subjects().length === 1 && m.subjects()[0].sbj_kind === 6 && sub?.source === 'mdet' && sub.frames === 1 && on.every((c) => c >= 0.7),
      `kind 1: one subject, MDET's frame drawn on the rider: edges ${fmt(on)}, ${JSON.stringify(sub ?? null)}`);
    // the button: off, and on again at the kind it was
    press(button, 600);
    const off = cover();
    ok(value() === 0 && m.kind === null && off.every((c) => c < 0.2), `${button} turns it off and the frame goes: setting ${value()}, MDET ${m.kind}, edges ${fmt(off)}`);
    press(button);
    offers(12);
    ok(value() === 1 && m.kind === 1 && cover().every((c) => c >= 0.7), `${button} turns it on again: setting ${value()}, MDET ${m.kind}, edges ${fmt(cover())}`);
    // S1, S2 and MENU while it is on
    press('s1');
    press('s2', 1500);
    ok(lab.state() === SHOOTING && pl.phase === 'running' && pl.stand_ins_in_use().includes('S-TAKEPIC'), `S1 and S2, a picture taken: GUI 0x${lab.state().toString(16)}, ${pl.phase}`);
    press('menu', 900);
    const menu = lab.state();
    press('menu', 900);
    ok(menu !== SHOOTING && lab.state() === SHOOTING && pl.phase === 'running', `MENU opens (0x${menu.toString(16)}) and closes (0x${lab.state().toString(16)})`);
    ok(pl.app_blocked() === null, `the application waits for nothing but its own work: ${JSON.stringify(pl.app_blocked())}`);
    const used = pl.stand_ins_in_use();
    ok(['S-TAKEMDET', 'H-CPU3MDET', 'S-DML', 'S-LEARNDATA'].every((x) => used.includes(x)) && !used.includes('S-SUBJECT') && !used.includes('S-MDETDL') && s.cpu3.errlogs.length === 0,
      `the stand-ins named, no error log on core 3: ${used.filter((x) => /MDET|DML|SUBJ|LEARN/.test(x))}, ${JSON.stringify(s.cpu3.errlogs.slice(0, 4))}`);
  });

  await run(`${MODEL}, MDET not started`, false, ({ pl, s, m, idle, dial }) => {
    const before = pl.app_blocked();
    dial();
    let b = null;
    for (let i = 0; i < 16 && !b; i++) { idle(500); b = pl.app_blocked(); }
    ok(!m && s.camapp.subject === null && before === null && b?.name === 'HIGHLEVEL_MAIN' && /data queue/.test(b.on),
      `the control: the dial's step blocks the application: ${b ? blockedText(b).slice(0, 400) : `not blocked, ${pl.phase}`}`);
  });
  return { checks, bad, model: MODEL };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await mdetMk2Session();
  console.log(`subject detection on ${r.model}: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
