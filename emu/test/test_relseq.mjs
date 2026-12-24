// S-RELSEQ's release under control camapp 1 follows the camera's own settings (src/lab/camapp.mjs release_start,
// src/lab/drive.mjs; docs/hle-gaps/4.3.md 4.3.83):
//   relseqUnits    (firmware-free) the rec view's callbacks by MODE_RECVIEW, and their order where a key ends it
//   recviewSession (firmware) on the body of OM_EMU_MODEL (E144 by default): the rec view lasts MODE_RECVIEW x 0.1 s of
//                  lab time from END_SHOOTING_PICTURE and is none at 0; MENU in it calls the application's
//                  cancelRecview and ends it, PLAY's end of the shooting service ends it, at MODE_RECVIEW_AUTO the
//                  playback opens. Controls: the mutant recview-500ms (the constant before 4.3.83) lasts 500 ms at
//                  every value; no-rvview (the rec view component's word left at its standby) leaves the rec view on
//                  under the menu
//   node emu/test/test_relseq.mjs [--units] [--recview]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';

// one body of each GUI: E144 (E143's), E130 (the shooting phase a word) and E118 (no RecView names)
export const RELSEQ_BODIES = ['E144', 'E130', 'E118'];
const J = JSON.stringify;
const PLAYING = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', MENU = 'SS_MENU/ID_ST_MENU';
const MODE_RECVIEW = 19;

export async function relseqUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const stub = (value, more = {}) => {
    const c = Object.create(CamApp.prototype);
    Object.assign(c, { timed: [], posts: [], in_recview: false, recview_play: false, recview_cancel: null,
      s: { opts: {}, lab: { lab_time: () => 0, get: (id) => (id === MODE_RECVIEW ? value : NaN) } }, post_all(l) { c.posts.push(...l.map(([n]) => n)); } }, more);
    return c;
  };
  const view = (value, opts = {}) => {
    const c = stub(value);
    c.s.opts = opts;
    c.release_recview(8e6);
    return J([c.timed.map(([t, n]) => `${n} ${t / 1e6}`), c.recview_play]);
  };
  const lasts = (ms) => J([['START_RECVIEW 8', `END_RECVIEW ${8 + ms}`, `START_THROUGH_IMAGE_PROCESS ${8 + ms}`], false]);
  ok(view(3) === lasts(300) && view(10) === lasts(1000) && view(200) === lasts(20000), `MODE_RECVIEW 3, 10, 200: ${view(3)}, ${view(10)}, ${view(200)}`);
  ok(view(0) === J([['START_THROUGH_IMAGE_PROCESS 8'], false]), `0: no rec view, the through image: ${view(0)}`);
  ok(view(255) === J([['START_RECVIEW 8'], true]), `255: the playback asked for in the rec view: ${view(255)}`);
  ok(view(30, { mutant: 'recview-500ms' }) === lasts(500), `the mutant recview-500ms: ${view(30, { mutant: 'recview-500ms' })}`);
  for (const v of [1, 201, 254, 256]) {
    let e = null;
    try { view(v); } catch (x) { e = x.message; }
    ok(/^S-RELSEQ: MODE_RECVIEW \(setting 19\) \d+: no time/.test(e ?? ''), `MODE_RECVIEW ${v} is refused: ${e}`);
  }
  for (const [by, want] of [['S1', 'START_THROUGH_IMAGE_PROCESS,END_RECVIEW'], ['key', 'END_RECVIEW,START_THROUGH_IMAGE_PROCESS'], ['service', 'END_RECVIEW']]) {
    const timed = [[1, 'END_RECVIEW', 0], [1, 'START_THROUGH_IMAGE_PROCESS', 0], [2, 'UPDATE_SHOOTING_TIME', 1]];
    const c = stub(30, { in_recview: true, timed: [...timed] }), off = stub(30, { timed: [...timed] });
    c.recview_end(by);
    off.recview_end(by);
    ok(c.posts.join() === want && c.timed.map(([, n]) => n).join() === 'UPDATE_SHOOTING_TIME' && off.posts.length === 0 && off.timed.length === 3,
      `the rec view ended by ${by}: ${c.posts.join()} (want ${want}), left ${J(c.timed)}; with none on ${off.posts.join() || 'nothing'}`);
  }
  return { checks, bad };
}

// A session under control camapp 1 with a card in memory; posts: S-RELSEQ's callbacks [lab ms, name]; files(): the
// pictures on the card, read by refs/volume.mjs
export async function openRelease(mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  pl.open_session();
  const s = pl.session, cam = s.camapp, posts = [], own = cam.post_all.bind(cam);
  cam.post_all = (l) => { for (const [n] of l) posts.push([s.lab.lab_time() / 1e6, n]); return own(l); };
  const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 20e6)); };
  const edge = (k, a, ms) => { s.key(k, a); cam.pump(); idle(ms); };
  const x = {
    pl, s, cam, posts, idle, edge,
    press(k, ms = 1000) { edge(k, 'down', 100); edge(k, 'up', ms); },
    files() {
      const v = openVolume((lba, n) => s.storage.card.read(lba, n)), dcim = v.find('DCIM');
      return dcim ? v.list(dcim).filter((d) => d.dir && /^1/.test(d.name)).flatMap((d) => v.list(d)).filter((f) => /\.JPG$/.test(f.name)).map((f) => f.name) : [];
    },
    state: () => s.lab.state_names.get(s.lab.state()),
    // S1 and S2 pressed and let go; the callbacks from S2 on are in posts
    shoot(ms) { edge('s1', 'down', 200); posts.length = 0; edge('s2', 'down', 60); edge('s2', 'up', 0); edge('s1', 'up', ms); },
    ms(name, from) { const t = posts.find(([, n]) => n === name)?.[0], f = posts.find(([, n]) => n === from)?.[0]; return t === undefined || f === undefined ? null : Math.round(t - f); },
    close() { try { pl.close_session(); } catch { /* closed */ } },
  };
  idle(2000);
  return x;
}
export function checker() {
  const bad = [];
  const u = { checks: 0, bad, ok(cond, what) { u.checks++; if (!cond) bad.push(what); } };
  return u;
}
export const FRAME_MS = 34;   // a callback comes at the first idle slice after its time, one display frame at most (30 Hz)

export async function recviewSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  // the time from END_SHOOTING_PICTURE to END_RECVIEW, for each value; null: no rec view
  const times = (x) => [10, 30, 0].map((v) => {
    x.s.set(MODE_RECVIEW, v);
    const n = x.files().length;
    x.shoot(v * 100 + 700);
    return { v, ms: x.ms('END_RECVIEW', 'END_SHOOTING_PICTURE'), through: x.posts.some(([, k]) => k === 'START_THROUGH_IMAGE_PROCESS'), state: x.state(), taken: x.files().length - n };
  });
  const near = (ms, want) => ms !== null && Math.abs(ms - want) <= FRAME_MS;
  {
    const x = await openRelease(undefined);
    try {
      const t = times(x);
      ok(near(t[0].ms, 1000) && near(t[1].ms, 3000) && t[2].ms === null, `${MODEL}: the rec view at MODE_RECVIEW 10, 30 and 0: ${J(t)} (want 1000 ms, 3000 ms, none)`);
      ok(t.every((r) => r.through && r.taken === 1 && r.state === SHOOTING), `${MODEL}: a picture, the through image and the shooting screen after each: ${J(t)}`);
      // MENU in the rec view: the application asks for its state (4) and calls cancelRecview; S1 in it ends it as well
      x.s.set(MODE_RECVIEW, 200);
      x.shoot(400);
      const on = x.cam.in_recview;
      x.press('menu', 600);
      ok(on && !x.cam.in_recview && x.state() === MENU && x.ms('END_RECVIEW', 'END_SHOOTING_PICTURE') < 1000, `${MODEL}: MENU ends a 20 s rec view (${x.ms('END_RECVIEW', 'END_SHOOTING_PICTURE')} ms) and opens the menu (${x.state()})`);
      x.press('menu');
      x.shoot(400);
      x.press('s1', 300);
      ok(!x.cam.in_recview && x.posts.map(([, n]) => n).join().endsWith('START_THROUGH_IMAGE_PROCESS,END_RECVIEW,START_FOCUS,END_FOCUS'), `${MODEL}: S1 ends it before its AF: ${x.posts.map(([, n]) => n).join()}`);
      x.shoot(400);
      x.press('play');
      ok(!x.cam.in_recview && x.state() === PLAYING && x.posts.at(-1)[1] === 'END_RECVIEW', `${MODEL}: PLAY ends it with the shooting service (${x.state()}, ${x.posts.at(-1)[1]} last)`);
      x.press('play');
      // MODE_RECVIEW_AUTO: the playback opens on the picture by itself
      x.s.set(MODE_RECVIEW, 255);
      x.shoot(2000);
      ok(x.state() === PLAYING && !x.cam.in_recview && x.cam.shooting === false, `${MODEL}: MODE_RECVIEW_AUTO opens the playback: ${x.state()}, ${x.posts.map(([, n]) => n).join()}`);
      x.press('play');
      x.s.set(MODE_RECVIEW, 5);
      const n = x.files().length;
      x.shoot(1000);
      ok(x.state() === SHOOTING && x.files().length === n + 1, `${MODEL}: a picture after it: ${x.state()}, ${x.files().length - n}`);
    } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    const x = await openRelease('recview-500ms');
    try {
      const t = times(x);
      ok(t.every((r) => near(r.ms, 500)), `${MODEL}, the mutant recview-500ms: ${J(t)} (want 500 ms at each value)`);
    } catch (e) { ok(false, `${MODEL}, the mutant recview-500ms: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    const x = await openRelease('no-rvview');
    try {
      x.s.set(MODE_RECVIEW, 200);
      x.shoot(400);
      x.press('menu', 600);
      ok(x.cam.in_recview && x.state() === MENU, `${MODEL}, the mutant no-rvview: the rec view runs on under the menu (${x.cam.in_recview}, ${x.state()})`);
    } catch (e) { ok(false, `${MODEL}, the mutant no-rvview: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

export const RELSEQ_PARTS = [['--units', 'S-RELSEQ, units', relseqUnits], ['--recview', 'the rec view\'s length', recviewSession]];
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  let n = 0;
  for (const [flag, name, fn] of RELSEQ_PARTS) {
    if (argv.length && !argv.includes(flag)) continue;
    const u = await fn();
    console.log(`${name}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
