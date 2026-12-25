// The menu's Recording Volume page under control camapp 1 (src/lab/camapp.mjs S-SNDLEVEL; src/fw/facts.mjs soundLevel;
// docs/model-survey.md finding 179), whose first draw waits for the sound component's level readout:
//   recvolumeSession  (firmware) on the body of OM_EMU_MODEL (E142 by default): the page opens from the menu (OK, or
//                     RIGHT where the menu has a page per microphone), UP twice changes the value on the display and
//                     sets 2 (MODE_MIC_LEVEL by the application's getter), OK keeps it, MENU leaves the menu and
//                     S-SNDLEVEL is listed; the page opened once more by a key held 20 ms draws and MENU leaves it
//                     without a change. Negative control (the mutant no-sndlevel): the page's first key ends in the
//                     GUI's event storm
//   node emu/test/test_recvolume.mjs          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E142';

const ROW = 'menu left down down right down', DEEP = 'menu left down down right down down down down down ok right right';
// the keys to the row, the key that opens the page, how many MENUs leave the menu from the row, and MODE_MIC_LEVEL's id:
// by its name in E139's, E130's and E133's tables (host/setnames.mjs), on the others, whose tables that does not read,
// the one setting of 1..2399 that UP changed on the page (X; on E130 and E133 the same one)
const PATHS = { E142: [ROW, 'ok', 1, 652], E140: [ROW, 'ok', 1, 652], E130: [ROW, 'ok', 1, 652], E133: [ROW, 'ok', 1, 652], E145: [`menu s1 ${ROW}`, 'ok', 1, 653], E139: [DEEP, 'right', 4, 650] };
export const RECVOLUME_BODIES = Object.keys(PATHS);

const SHOOTING = 0x0108;   // SS_COMMON/ID_ST_CA_REQ_DISP

async function run(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  const r = { steps: [] }, [path, open, menus, id] = PATHS[MODEL];
  try {
    pl.open_session();
    const s = pl.session, cam = s.camapp;
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    const press = (k, held = 100) => { s.key(k, 'down'); cam.pump(); idle(held); s.key(k, 'up'); cam.pump(); idle(500); };
    const note = (what) => r.steps.push([what, createHash('sha256').update(s.frame('boundary', true)[2]).digest('hex').slice(0, 12), s.lab.get(id) << 16 >> 16, cam.sound_answers, s.lab.state()]);
    idle(1500);
    for (const k of path.split(' ')) press(k);
    note('row');
    press(open); note('page');
    press('up'); press('up'); note('up');
    press('ok'); note('ok');
    press(open, 20); note('page again');
    press('menu'); note('back');
    for (let i = 0; i < menus; i++) press('menu');
    note('left');
    r.used = pl.stand_ins_in_use().includes('S-SNDLEVEL');
  } catch (e) { r.error = e.message.slice(0, 300); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function recvolumeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = await run(undefined), at = Object.fromEntries(r.steps.map(([k, frame, value, answers, state]) => [k, { frame, value, answers, state }]));
  const all = `${MODEL}: ${JSON.stringify(r)}`;
  ok(!r.error && r.steps.length === 7, `${all}: the seven steps`);
  if (r.steps.length === 7) {
    ok(at.row.value === 0 && at.row.answers === 0, `${all}: the setting 0 and no readout asked for before the page`);
    ok(at.page.answers > 0 && at.page.frame !== at.row.frame, `${all}: the page draws, its readout answered`);
    ok(at.up.frame !== at.page.frame && at.up.value === 2, `${all}: UP changes the page and the setting`);
    ok(at.ok.value === 2 && at.ok.frame !== at.up.frame && at.ok.frame !== at.row.frame, `${all}: OK keeps 2 and the row shows it`);
    ok(at['page again'].answers > at.ok.answers && at['page again'].frame === at.up.frame, `${all}: the page again, by a short press, at the stored value`);
    ok(at.back.frame === at.ok.frame && at.back.value === 2, `${all}: MENU goes back to the row`);
    ok(at.left.state === SHOOTING && at.left.value === 2, `${all}: MENU leaves the menu`);
  }
  ok(r.used === true, `${all}: S-SNDLEVEL listed`);
  const m = await run('no-sndlevel');
  ok(/event storm/.test(m.error ?? '') && m.steps.length === 1, `${MODEL}, the mutant no-sndlevel: the page's first key storms: ${JSON.stringify(m)}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const u = await recvolumeSession();
  console.log(`the Recording Volume page: ${u.checks - u.bad.length}/${u.checks}`);
  u.bad.forEach((x) => console.log('  ', x));
  process.exit(u.bad.length ? 1 : 0);
}
