// The live view on the kind-2 VSC through the body's own TH API (S-SCENE with H-REQ; src/lab/display.mjs live_view and
// lv_scaled, src/fw/facts.mjs lvBank and throughApi, src/dev/vsccompose2.mjs 'IMG plane p in format 0';
// docs/model-survey.md finding 169):
//   k2lvUnits    (firmware-free) the facts are the kind-2 bodies' alone and a request packed by their layouts has its
//                coordinates where E144's, E130's and E125's attaches read them
//   k2lvSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs one of each layout and bank, each in a process
//                of its own), from the start on the TFT: live view on puts the scene in the frame, with the state's
//                first word and the channel's DMA9 at the request's start and IMG1 on; a frame composes in each of S1,
//                S2, INFO, MENU and PLAY, open and closed again; live view off takes the scene away. With an EVF, the
//                same on and off from a start on it. On a body whose live view follows Image Aspect (lvarea.mjs), 1:1
//                and 3:4, whose crop starts off the 64-byte boundary, compose and hold as well. Negative control: the mutant th-no-request (the bank filled, the
//                TH API not asked) leaves each frame as the firmware has it: on is off's, and the scene's steps differ
//   node emu/test/test_k2lv.mjs [--units] [--session]          (OM_EMU_MODEL=a kind-2 body for the session)
const J = JSON.stringify;
const ASPECTS = [['1:1', 4], ['3:4', 9], ['4:3', 1]];
const KEYS = ['s1', 's2', 'info', 'menu', 'play'];

export async function k2lvUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { FAMILIES } = await import('../src/fw/board.mjs');
  const kind2 = Object.entries(MODELS).filter(([k, m]) => FAMILIES[m.board.family].vsc.kind === 2).map(([k]) => k).sort();
  const with_ = Object.entries(FACTS).filter(([, f]) => f.display.through).map(([k]) => k).sort();
  ok(kind2.length === 13 && J(kind2) === J(with_), `display.through on the kind-2 bodies alone: ${J(with_)}, kind 2 ${J(kind2)}`);
  const { packThRequest, ThRequest } = await import('../src/lab/display.mjs');
  const r = ThRequest.scaled(1, 0x11223344, [101, 102], [103, 104], [105, 106], [107, 108], [109, 110]);
  const at = (layout) => { const b = packThRequest(r, layout), v = new DataView(b.buffer); return Array.from({ length: 12 }, (_, k) => v.getUint16(36 + 2 * k, true)); };
  const coord = [101, 102], area = [109, 110], rest = [103, 104, 105, 106, 107, 108];
  ok(J(at({ cut: 0, area: true })) === J([0, 0, ...coord, ...area, ...rest]), `E144's layout: the coordinate at 40, its place at 56: ${J(at({ cut: 0, area: true }))}`);
  ok(J(at({ cut: 4, area: true })) === J([...coord, ...area, ...rest, 0, 0]), `E130's: at 36 and 52: ${J(at({ cut: 4, area: true }))}`);
  ok(J(at({ cut: 4, area: false })) === J([...coord, ...rest, 0, 0, 0, 0]), `E125's: at 36 and 48, without the element's size: ${J(at({ cut: 4, area: false }))}`);
  return { checks, bad };
}

async function run(device, mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const D = await import('../src/lab/display.mjs'), { areaFns } = await import('../src/lab/lvarea.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, device, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = { steps: [], crops: [] };
  try {
    pl.open_session();
    const s = pl.session, c = D.DEVICE[device].channel, ch = s.lab.sim.m.devices.vsc.ch[c];
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    const step = (name, fn) => {
      try {
        fn();
        const f = s.frame('boundary');
        r.steps.push({ name, gui: s.lab.state(), size: [f[0], f[1]], sha: createHash('sha256').update(Uint32Array.from(f[2])).digest('hex').slice(0, 16),
          // the state's word, DMA9 (the plane's address) and IMG1's bit of DMA7, all of the request's start
          held: s.lv ? s.lab.sim.u32(D.IMG_STATE + D.IMG_STATE_STRIDE * c) === s.lv.start && ch.m[0x038 / 4] >>> 0 === s.lv.start && !!(ch.m[0x030 / 4] & 0x20) : null });
      } catch (e) { r.steps.push({ name, error: e.message.slice(0, 300) }); }
    };
    const key = (id) => { for (const action of ['down', 'up']) { pl.run_input({ type: 'key', id, action }); idle(80); } idle(id === 's2' ? 1500 : 500); };
    idle(5000);                                  // past the start's own redraws (E133's comes after 3 s)
    step('off', () => {});
    step('on', () => { pl.run_input({ type: 'scene', change: { liveview: true } }); idle(500); });
    const fns = areaFns(s.lab.image);
    r.aspects = fns !== undefined;
    if (r.aspects) for (const [name, v] of ASPECTS) step(name, () => { pl.run_input({ type: 'token', token: `SET:${fns.aspect}=${v}` }); idle(500); r.crops.push(s.lv.geometry.crop[0] % 32); });
    if (device === 'tft') for (const id of KEYS) for (const n of id[0] === 's' ? [''] : ['', ' again']) step(id + n, () => key(id));
    step('gone', () => { pl.run_input({ type: 'scene', change: { liveview: false } }); idle(500); });
    r.used = pl.stand_ins_in_use();
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function k2lvSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  if (BOARD.vsc.kind !== 2) return { checks: 1, bad: [`${MODEL}: not a kind-2 body`], notes };
  const at = (x, name) => x.steps.find((t) => t.name === name) ?? {};
  for (const device of process.env.OM_EMU_K2LV_EVF === '1' ? ['tft', 'evf'] : ['tft']) {
    const r = await run(device), m = await run(device, 'th-no-request'), who = `${MODEL} ${device}`;
    const errs = [...r.steps, ...m.steps].filter((t) => t.error);
    ok(!r.error && !m.error && !errs.length && r.steps.length === (device === 'tft' ? 11 : 3) + (r.aspects ? ASPECTS.length : 0), `${who}: every step composes: ${r.error ?? m.error ?? J(errs)}`);
    ok(at(r, 'on').held === true && at(r, 'on').sha !== at(r, 'off').sha, `${who}: live view on, IMG1 at the request's start, changes the frame: ${J([at(r, 'off'), at(r, 'on')])}`);
    if (r.aspects) {
      ok(r.crops[0] && r.crops[1] && new Set(['on', '1:1', '3:4'].map((n) => at(r, n).sha)).size === 3,
        `${who}: 1:1 and 3:4, cropped from ${J(r.crops)} pixels past a 64-byte boundary, are frames of their own: ${J(['on', '1:1', '3:4', '4:3'].map((n) => at(r, n)))}`);
    }
    const lost = r.steps.filter((t) => t.held === false);
    ok(!lost.length, `${who}: IMG1 keeps the request's start in every step: ${J(lost)}`);
    ok(at(r, 'gone').sha !== at(r, 'on').sha && at(r, 'gone').held === null, `${who}: live view off takes the scene away: ${J([at(r, 'on'), at(r, 'gone')])}`);
    ok(r.used?.includes('S-SCENE') && r.used.includes('H-REQ') && !r.used.includes('S-K3IMG'), `${who}: S-SCENE and H-REQ listed in use: ${J(r.used)}`);
    ok(at(m, 'on').sha === at(m, 'off').sha && at(m, 'on').sha === at(r, 'off').sha && at(m, 'on').held === false,
      `${who}, the mutant th-no-request: live view on leaves the frame as it was: ${J([at(m, 'off'), at(m, 'on')])}`);
    const scene = ['on', 's1', 's2', 'info', 'info again', 'menu again', 'play again'].filter((n) => at(r, n).sha && at(r, n).sha === at(m, n).sha);
    ok(!scene.length, `${who}: the scene is in the frame of each step outside the menu and playback (as the mutant's in ${J(scene)})`);
    notes.push(`${who}: ${J(r.steps)}`, `${who}, th-no-request: ${J(m.steps)}`);
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  for (const [flag, what, fn] of [['--units', 'the TH request\'s layouts', k2lvUnits], ['--session', 'live view on the kind-2 VSC', k2lvSession]]) {
    if (!all && !argv.includes(flag)) continue;
    const r = await fn();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    if (process.argv.includes('-v')) (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
