// S-RELSEQ's release under control camapp 1 follows the camera's own settings (src/lab/camapp.mjs release_start,
// src/lab/drive.mjs; docs/hle-gaps/4.3.md 4.3.83):
//   relseqUnits    (firmware-free) the rec view's callbacks by MODE_RECVIEW, and their order where a key ends it
//   recviewSession (firmware) on the body of OM_EMU_MODEL (E144 by default): the rec view lasts MODE_RECVIEW x 0.1 s of
//                  lab time from END_SHOOTING_PICTURE and is none at 0; MENU in it calls the application's
//                  cancelRecview and ends it, PLAY's end of the shooting service ends it, at MODE_RECVIEW_AUTO the
//                  playback opens. Controls: the mutant recview-500ms (the constant before 4.3.83) lasts 500 ms at
//                  every value; no-rvview (the rec view component's word left at its standby) leaves the rec view on
//                  under the menu
//   selftimerSession (firmware) the same body with the drive at its 2 s, 12 s and custom self timer: no file before the
//                  time and one (custom: its count) after it, E143's callbacks in its order, the count word the GUI
//                  polls, the icon on the screen between; S1, S2 and PLAY change nothing in it, MENU aborts it with
//                  no picture; PLAY opens after it. Control: the mutant no-selftimer takes the picture at once
//   bulbSession    (firmware) E144 at the dial's B and E130 in M past 60 s, MODE_SHUTTER -32768: no file while S2 is
//                  held, one after it goes up whose ExposureTime is the time held, for two times; LIVE TIME's and LIVE
//                  COMP's shots stop with their names. Control: the mutant bulb-default ends it at a shutter time
//   seriesSession  (firmware) a sequential drive's, an AE, ART or HDR bracket's and a multiple exposure's release stop by
//                  name with no picture, and an AE or ART bracket set but switched off takes one. Control: the mutant
//                  series-single takes one single picture
//   touchSession   (firmware) the same settings with the touch shutter's release (docs/hle-gaps/4.3.md 4.3.84), E144 and
//                  E130: a tap at the 2 s self timer has its picture after it; the rec view lasts MODE_RECVIEW from the
//                  finger's lift on, as E143's own does, and at its AUTO the playback opens after the lift; at BULB the
//                  application asks for no picture. Control: the mutant no-touch-hold (the holds read the session's
//                  keys alone) starts the rec view under the finger
//   node emu/test/test_relseq.mjs [--units] [--recview] [--selftimer] [--bulb] [--series] [--touch]   (exit 1 on a failure)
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
  // a touch release's rec view waits for the finger's lift, and keeps the time the exposure still needs
  const finger = (opts, now) => {
    let t = 0;
    const c = stub(10, { touch_held: true, touch_gestures: [], touch_recview: null, touch_releases: 1, log: [], key() {} });
    c.s.opts = opts;
    c.s.lab.lab_time = () => t;
    c.release_recview(8e6);
    const before = c.timed.length;
    t = now;
    c.touch_gestures.push(1);
    c.touch_release();
    return J([before, c.timed.map(([at]) => at / 1e6)]);
  };
  ok(finger({}, 5e6) === '[0,[8,1008,1008]]' && finger({}, 500e6) === '[0,[500,1500,1500]]' && finger({ mutant: 'no-touch-hold' }, 500e6) === '[3,[8,1008,1008]]',
    `a touch release's rec view from the lift: ${finger({}, 5e6)}, ${finger({}, 500e6)}, no-touch-hold ${finger({ mutant: 'no-touch-hold' }, 500e6)}`);
  const rests = [false, true].map((touch_held) => { const c = stub(0, { touch_held, recording: null }); c.s.pressed = new Set(); return [c.standby(), c.end_rest()]; });
  ok(J(rests) === '[[true,true],[false,false]]', `the sequence at rest without and with a touch release's finger: ${J(rests)}`);
  // the drive's self timer: the settings' records as src/lab/drive.mjs gives them
  const ids = { drive: 7, custom: 20, records: new Map([[0, { take: 0, drive: 0, seconds: 2 }], [5, { take: 0, drive: 1, seconds: 12 }],
    [24, { take: 0, drive: 5, seconds: 2 }], [9, { take: 0, drive: 2, seconds: 2 }]]) };
  const timer = (value, opts = {}) => {
    const c = stub(0, { drive_ids: ids });
    c.s.opts = opts;
    c.s.lab.get = (id) => ({ 7: value, 20: 3, 21: 5, 22: 1 })[id];
    try { const t = c.release_timer(); return t && [t.left, t.ms, t.interval]; } catch (e) { return e.message; }
  };
  ok(timer(0) === null && J(timer(5)) === '[1,12000,0]' && J(timer(24)) === '[3,1000,500]' && timer(5, { mutant: 'no-selftimer' }) === null,
    `the timer by the drive: ${J([timer(0), timer(5), timer(24)])}`);
  ok(/^S-RELSEQ: MODE_DRIVE 2 .* not modelled$/.test(timer(9)) && /^S-RELSEQ: the drive \(setting 7\) 6 has no record/.test(timer(6)), `a remote drive and an unknown value are refused: ${timer(9)} | ${timer(6)}`);
  const bulb = (tv, timer = null, keys = ['s1', 's2']) => {
    const c = stub(0);
    c.s.lab.get = (id) => (id === 4 ? tv >>> 0 : NaN);
    c.s.pressed = new Set(keys);
    try { return c.release_bulb(timer); } catch (e) { return e.message; }
  };
  ok(bulb(2048) === false && bulb(-32768) === true && [bulb(32767), bulb(-32767), bulb(-32768, { left: 1 }), bulb(-32768, null, [])].every((e) => /^S-RELSEQ: a (LIVE TIME|LIVE COMP|BULB) shot .* not modelled/.test(e)),
    `BULB by MODE_SHUTTER, LIVE TIME, LIVE COMP, a BULB after a timer and one with no S2 refused: ${J([bulb(2048), bulb(-32768), bulb(32767), bulb(-32767), bulb(-32768, { left: 1 }), bulb(-32768, null, [])])}`);
  const single = (drive, ae, menu, auto, bracket = { ae: 30, menu: 31, auto: 5 }, [art, hdr, multi] = [0, 0, 0]) => {
    const c = stub(0, { drive_ids: { drive: 7, records: new Map([[0, { take: 0 }], [11, { take: 1 }]]), bracket: { art: 40, hdr: 41, multi: 42, ...bracket } } });
    c.s.lab.get = (id) => ({ 7: drive, 30: ae, 31: menu, 5: auto, 40: art, 41: hdr, 42: multi })[id];
    try { c.release_single(); return null; } catch (e) { return e.message; }
  };
  const alone = { ae: 30, menu: null, auto: null }, refused = [single(11, 0, 0, 0), single(0, 6, 1, 0), single(0, 6, 1, 6), single(0, 0, 1, 30), single(0, 4, undefined, undefined, alone)];
  ok(single(0, 6, 0, 0) === null && single(0, 0, 1, 0) === null && single(0, 0, undefined, undefined, alone) === null, 'a single drive with the bracket off is taken');
  ok(refused.map((e) => /^S-RELSEQ: (a sequential drive|an AE bracket|a bracket) .* is not modelled$/.exec(e ?? '')?.[1]).join() === 'a sequential drive,an AE bracket,an AE bracket,a bracket,an AE bracket', `a series is refused: ${J(refused)}`);
  const other = (menu, v) => single(0, 0, menu, 0, undefined, v), names = [[1, [1, 0, 0]], [0, [0, 30, 0]], [0, [0, 0, 2]]].map(([m, v]) => /^S-RELSEQ: (an ART bracket|an HDR bracket|a multiple exposure) .* is not modelled$/.exec(other(m, v) ?? '')?.[1]);
  ok(names.join() === 'an ART bracket,an HDR bracket,a multiple exposure' && other(0, [1, 0, 0]) === null, `the other series are refused, the ART bracket with the switch on alone: ${J([names, other(0, [1, 0, 0])])}`);
  const run = (t, now) => {
    const wrote = [], c = stub(0, { timer: { left: 1, ms: 2000, interval: 0, t0: 0, due: 2e9, ...t }, log: [], timed: [[1, 'START_EXPOSE', 0], [1, 'END_SELF_TIMER', 0], [1, 'START_SELF_TIMER', 0]] });
    Object.assign(c.s.lab, { lab_time: () => now, sim: { write: (a, b) => wrote.push(b[0] | b[1] << 8) } });
    c.post_all = (l, picture) => c.posts.push([...l.map(([n]) => n), picture]);
    return { c, wrote };
  };
  const counts = [0, 0.999e9, 1e9, 1.5e9].map((now) => { const r = run({}, now); r.c.timer_count(); return r.wrote[0]; });
  ok(J(counts) === '[2000,2000,1000,1000]', `the count word in whole seconds: ${J(counts)}`);
  const waits = run({}, 1e9), exposes = run({ due: Infinity }, 1e9);
  waits.c.timer_end();
  exposes.c.timer_end();
  ok(waits.c.timer === null && J(waits.c.posts) === '[["END_SHOOTING_PICTURE",false]]' && waits.c.timed.length === 1 && J(waits.wrote) === '[0]',
    `the timer aborted: ${J([waits.c.posts, waits.c.timed, waits.wrote])}`);
  ok(exposes.c.timer === null && exposes.c.posts.length === 0 && exposes.c.timed[2][1] === 'END_SHOOTING_PICTURE', `aborted in an exposure, which ends the release: ${J(exposes.c.timed)}`);
  return { checks, bad };
}

// A session under control camapp 1 with a card in memory; posts: S-RELSEQ's callbacks [lab ms, name]; files(): the
// pictures on the card, read by refs/volume.mjs
export async function openRelease(mutant, more = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '1', x_mutant: mutant, ...more },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 });
  pl.open_session();
  const s = pl.session, cam = s.camapp, posts = [], own = cam.post_all.bind(cam);
  cam.post_all = (l, ...more) => { for (const [n] of l) posts.push([s.lab.lab_time() / 1e6, n]); return own(l, ...more); };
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
export const FRAME_MS = 70;   // a callback comes at the first idle slice after its time, two display frames at most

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

// the group id set to the record its getter answers as value, through the firmware's own setter
function setGroup(x, id, value) {
  const { lab } = x.s, sim = lab.sim, d = lab.descriptor(id).address, u16 = (a) => sim.u32(a) & 0xffff;
  const allowed = sim.u32(d + 4), values = sim.u32(d + 8), n = u16(d + 12) / 64;
  const k = Array.from({ length: n }, (_, i) => sim.u32(values + 4 * i)).indexOf(value);
  withRules(x, () => x.s.set_group(id, Array.from({ length: 16 }, (_, i) => sim.u32(allowed + 64 * k + 4 * i) >>> 0)));
}
// (the rules these setters evaluate read more settings than a scalar's usual ones)
function withRules(x, f) {
  const S = x.s.constructor, budget = S.SET_HOOKS;
  S.SET_HOOKS = 20000;
  try { f(); } finally { S.SET_HOOKS = budget; }
}
const setDrive = (x, value) => setGroup(x, x.ids.drive, value);
// an AE bracket of 5 frames, its switch on or off
const bracket = (x, on) => { setGroup(x, x.ids.bracket.ae, 4); if (x.ids.bracket.menu !== null) withRules(x, () => x.s.set(x.ids.bracket.menu, on)); };
// an ART bracket, the AE one off, the switch on or off
const art = (x, on) => { setGroup(x, x.ids.bracket.ae, 0); if (x.ids.bracket.menu !== null) withRules(x, () => x.s.set(x.ids.bracket.menu, on)); withRules(x, () => x.s.set(x.ids.bracket.art, 1)); };
const DRIVE_FOUND = { E144: [3265, 468], E130: [2081, 469], E118: [2075, 469] };   // the ids as probes found them (X)
const SELF_2S = 4, SELF_12S = 5, SELF_CUSTOM = 24, SINGLE = 0;

export async function selftimerSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const { createHash } = await import('node:crypto');
  const open = async (mutant) => { const x = await openRelease(mutant); x.ids = driveIds(x.s.lab.image); x.s.set(MODE_RECVIEW, 0); return x; };
  const seen = (x) => x.posts.map(([, n]) => n).join();
  const frame = (x) => { const [, , w] = x.s.frame('boundary', true); return createHash('sha256').update(new Uint8Array(w.buffer, w.byteOffset, w.byteLength)).digest('hex'); };
  const count = (x) => { const b = x.s.lab.sim.read(FACTS[MODEL].release.self_timer, 2); return b[0] | b[1] << 8; };
  const TIMED = 'START_SHOOTING_PICTURE,START_SELF_TIMER,START_EXPOSE,END_SELF_TIMER,END_EXPOSE,END_SHOOTING_PICTURE,START_THROUGH_IMAGE_PROCESS';
  {
    const x = await open(undefined);
    try {
      ok(J([x.ids.drive, x.ids.custom]) === J(DRIVE_FOUND[MODEL] ?? [x.ids.drive, x.ids.custom]), `${MODEL}: the drive's settings ${x.ids.drive} and ${x.ids.custom}`);
      for (const [value, s] of [[SELF_2S, 2], [SELF_12S, 12]]) {
        setDrive(x, value);
        x.idle(300);
        const n = x.files().length, f0 = frame(x);
        x.shoot(640);
        const f1 = frame(x), c1 = count(x);
        x.press('s1', 0); x.press('play', 0);
        x.idle(1000 * s - 1100);
        const early = x.files().length - n, before = seen(x), c2 = count(x), state = x.state();
        x.idle(500);
        ok(early === 0 && x.files().length === n + 1 && Math.abs(x.ms('START_EXPOSE', 'START_SELF_TIMER') - 1000 * s) <= FRAME_MS,
          `${MODEL}: the ${s} s timer: ${early} file(s) before it, ${x.files().length - n} after ${x.ms('START_EXPOSE', 'START_SELF_TIMER')} ms`);
        ok(before === 'START_SHOOTING_PICTURE,START_SELF_TIMER' && seen(x) === TIMED && state === SHOOTING, `${MODEL}: its callbacks, S1 and PLAY in it none: ${before} | ${seen(x)}, ${state}`);
        ok(f1 !== f0 && c1 === 1000 * s && c2 === 1000 && count(x) === 0, `${MODEL}: its icon on the screen (${f1 !== f0}), the count ${c1}, ${c2}, ${count(x)}`);
      }
      setDrive(x, SELF_CUSTOM);
      const [frames, interval, wait] = [0, 1, 2].map((k) => x.s.lab.get(x.ids.custom + k)), n = x.files().length;
      x.shoot(1000 * wait + 100 * interval * (frames - 1) + 600);
      const at = x.posts.filter(([, k]) => k === 'START_EXPOSE').map(([t]) => t);
      ok(x.files().length === n + frames && at.length === frames && x.posts.filter(([, k]) => k === 'END_SHOOTING_PICTURE').length === 1
        && at.slice(1).every((t, k) => t - at[k] >= 100 * interval && t - at[k] < 100 * interval + 3 * FRAME_MS),
      `${MODEL}: the custom timer's ${frames} frames ${interval / 10} s apart: ${x.files().length - n} file(s), exposures ${at.map((t) => Math.round(t - at[0])).join(', ')} ms, ${seen(x)}`);
      setDrive(x, SELF_2S);
      const m = x.files().length;
      x.shoot(400);
      x.press('menu', 2500);
      ok(x.files().length === m && seen(x) === 'START_SHOOTING_PICTURE,START_SELF_TIMER,END_SHOOTING_PICTURE' && x.state() === SHOOTING, `${MODEL}: MENU aborts it: ${x.files().length - m} file(s), ${seen(x)}, ${x.state()}`);
      x.shoot(2600);
      x.press('play');
      ok(x.files().length === m + 1 && x.state() === PLAYING, `${MODEL}: PLAY after a self timer's picture (${x.files().length - m}): ${x.state()}`);
      x.press('play');
      setDrive(x, SINGLE);
      x.shoot(300);
      ok(x.files().length === m + 2 && seen(x) === 'START_SHOOTING_PICTURE,START_EXPOSE,END_EXPOSE,END_SHOOTING_PICTURE,START_THROUGH_IMAGE_PROCESS', `${MODEL}: the single drive again: ${seen(x)}`);
    } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    const x = await open('no-selftimer');
    try {
      setDrive(x, SELF_2S);
      x.shoot(300);
      ok(x.files().length === 1 && !seen(x).includes('SELF_TIMER'), `${MODEL}, the mutant no-selftimer: the picture at once: ${x.files().length} file(s), ${seen(x)}`);
    } catch (e) { ok(false, `${MODEL}, the mutant no-selftimer: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

// the mode dial and the main dial to BULB: the B position, or M and on past its longest time (60 s)
const BULB_BODIES = ['E144', 'E130'], BULB = -32768, LIVE = [['LIVE TIME', 32767], ['LIVE COMP', -32767]];
const shutter = (x) => (x.s.lab.get(4) << 16) >> 16;
function toBulb(x) {
  const names = x.s.status().mode_dial_positions.map((p) => p.name);
  const turn = (n) => { x.s.dial_input('main', n); x.cam.pump(); x.idle(300); };
  x.s.switch_input('mode_dial', names.indexOf(names.includes('B') ? 'B' : 'M'));
  x.cam.pump();
  x.idle(1000);
  for (let n = 0; n < 80 && shutter(x) !== BULB; n++) turn(-1);
  return turn;
}

export async function bulbSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const exposure = (x) => {
    const v = openVolume((lba, n) => x.s.storage.card.read(lba, n)), [a, b] = readExif(v.data(v.find(x.cam.images.at(-1).file.path.split('\\').slice(1).join('/')))).exif.get(0x829A);
    return a / b;
  };
  // S2 held for ms: the files while it is, and after it
  const hold = (x, ms) => {
    const n = x.files().length;
    x.edge('s1', 'down', 200);
    x.posts.length = 0;
    const t0 = x.s.lab.lab_time();
    x.edge('s2', 'down', ms);
    const r = { held: x.files().length - n, before: x.posts.map(([, k]) => k).join() };
    r.ms = (x.s.lab.lab_time() - t0) / 1e6;
    x.edge('s2', 'up', 0);
    x.edge('s1', 'up', 600);
    r.files = x.files().length - n;
    r.after = x.posts.map(([, k]) => k).join();
    if (r.files) r.exif = exposure(x);
    return r;
  };
  {
    const x = await openRelease(undefined);
    try {
      x.s.set(MODE_RECVIEW, 0);
      const n = x.files().length;
      x.shoot(400);
      const short = exposure(x);
      ok(x.files().length === n + 1 && short > 0 && short < 0.1, `${MODEL}: a shot before, at its shutter time: ${short} s`);
      toBulb(x);
      ok(shutter(x) === BULB, `${MODEL}: MODE_SHUTTER ${shutter(x)}`);
      for (const ms of [900, 2500]) {
        const r = hold(x, ms);
        ok(r.held === 0 && r.files === 1 && r.before === 'START_SHOOTING_PICTURE,START_EXPOSE' && r.after === `${r.before},END_EXPOSE,END_SHOOTING_PICTURE,START_THROUGH_IMAGE_PROCESS`,
          `${MODEL}: BULB held ${ms} ms: ${J(r)}`);
        ok(Math.abs(r.exif * 1000 - r.ms) <= FRAME_MS, `${MODEL}: its ExposureTime ${r.exif} s, S2 held ${r.ms} ms`);
      }
    } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  for (const [name, value] of LIVE) {
    const x = await openRelease(undefined);
    let e = null;
    try {
      const turn = toBulb(x);
      for (let n = 0; n < 2 && shutter(x) !== value; n++) turn(-1);
      ok(shutter(x) === value, `${MODEL}: the main dial past BULB: MODE_SHUTTER ${shutter(x)} (want ${value})`);
      x.edge('s1', 'down', 200);
      x.edge('s2', 'down', 200);
    } catch (err) { e = err.message; }
    ok(new RegExp(`S-RELSEQ: a ${name} shot .* is not modelled`).test(e ?? ''), `${MODEL}: ${name}'s shot stops by name: ${String(e).slice(0, 200)}`);
    x.close();
  }
  {
    const x = await openRelease('bulb-default');
    try {
      toBulb(x);
      const r = hold(x, 900);
      ok(r.held === 1, `${MODEL}, the mutant bulb-default: the picture while S2 is held: ${J(r)}`);
    } catch (e) { ok(false, `${MODEL}, the mutant bulb-default: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

export async function seriesSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const open = async (mutant) => { const x = await openRelease(mutant); x.ids = driveIds(x.s.lab.image); return x; };
  const release = (x) => { try { x.shoot(400); return null; } catch (e) { return e.message; } };
  for (const [what, set] of [['a sequential drive', (x) => setDrive(x, 11)], ['an AE bracket', (x) => bracket(x, 1)], ['an ART bracket', (x) => art(x, 1)],
    ['an HDR bracket', (x) => { setGroup(x, x.ids.bracket.hdr, 30); x.idle(300); }], ['a multiple exposure', (x) => { x.s.set(x.ids.bracket.multi, 2); x.idle(300); }]]) {
    const x = await open(undefined);
    let e = null;
    try { set(x); e = release(x); } catch (err) { e = `not set: ${err.message}`; }
    ok((e ?? '').startsWith(`S-RELSEQ: ${what} (`) && x.files().length === 0 && x.posts.length === 0, `${MODEL}: ${what} stops by name: ${String(e).slice(0, 200)}, ${x.files().length} file(s), ${x.posts.length} callback(s)`);
    x.close();
  }
  {
    const x = await open(undefined);
    try {
      if (x.ids.bracket.menu !== null) {                       // (E148 has no switch: its AE group alone is the bracket)
        bracket(x, 0);
        ok(release(x) === null && x.files().length === 1, `${MODEL}: the bracket switched off: ${x.files().length} file(s)`);
        art(x, 0);
        ok(release(x) === null && x.files().length === 2, `${MODEL}: the ART bracket switched off: ${x.files().length} file(s) in all`);
      }
    } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    const x = await open('series-single');
    try {
      setDrive(x, 11);
      ok(release(x) === null && x.files().length === 1, `${MODEL}, the mutant series-single: one single picture (${x.files().length})`);
    } catch (e) { ok(false, `${MODEL}, the mutant series-single: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

export async function touchSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const open = async (mutant) => {
    const x = await openRelease(mutant, { touch: 'gui' });
    x.ids = driveIds(x.s.lab.image);
    x.press('s1');                                   // closes the start's date prompt, which a tap would answer
    x.s.set(MODE_RECVIEW, 0);
    return x;
  };
  const finger = (x, action, ms) => { x.pl.run_input({ type: 'touch', action, x: 300, y: 200 }); x.idle(ms); };
  // a finger on the live view for ms and gone for after: the files and callbacks while it is there, and after it
  const tap = (x, ms, after) => {
    const n = x.files().length, t0 = x.cam.touch_releases;
    x.posts.length = 0;
    finger(x, 'down', ms);
    const r = { held: x.files().length - n, state: x.state(), before: x.posts.map(([, k]) => k).filter((k) => !/FOCUS/.test(k)).join() };
    finger(x, 'up', after);
    return { ...r, files: x.files().length - n, after: x.posts.map(([, k]) => k).filter((k) => !/FOCUS/.test(k)).join(), touches: x.cam.touch_releases - t0, down: x.cam.touch_held };
  };
  const ENDS = 'END_EXPOSE,END_SHOOTING_PICTURE', STARTS = 'START_SHOOTING_PICTURE,START_EXPOSE', THROUGH = 'START_THROUGH_IMAGE_PROCESS';
  {
    const x = await open(undefined);
    try {
      setDrive(x, SELF_2S);
      x.idle(300);
      const early = tap(x, 60, 1500), n = x.files().length;
      x.idle(1000);
      ok(early.touches === 1 && early.files === 0 && !early.down && early.after === 'START_SHOOTING_PICTURE,START_SELF_TIMER' && x.files().length === n + 1
        && Math.abs(x.ms('START_EXPOSE', 'START_SELF_TIMER') - 2000) <= FRAME_MS, `${MODEL}: a tap at the 2 s timer: ${J(early)}, ${x.files().length - n} file(s) after ${x.ms('START_EXPOSE', 'START_SELF_TIMER')} ms`);
      setDrive(x, SINGLE);
      x.s.set(MODE_RECVIEW, 10);
      const v = tap(x, 800, 1500);
      ok(v.files === 1 && !v.down && !v.before.includes('RECVIEW') && Math.abs(x.ms('END_RECVIEW', 'START_RECVIEW') - 1000) <= FRAME_MS && x.state() === SHOOTING, `${MODEL}: a tap's rec view at MODE_RECVIEW 10: ${x.ms('END_RECVIEW', 'START_RECVIEW')} ms, ${J(v)}, ${x.state()}`);
      x.s.set(MODE_RECVIEW, 255);
      const auto = tap(x, 800, 1500);
      ok(auto.held === 1 && auto.state !== PLAYING && !auto.before.includes('REQUEST_PLAY') && auto.after.includes('REQUEST_PLAY') && x.state() === PLAYING, `${MODEL}: at MODE_RECVIEW_AUTO the playback opens after the lift: ${J(auto)}, ${x.state()}`);
      x.press('play');
      x.s.set(MODE_RECVIEW, 0);
      const again = tap(x, 60, 1000);
      ok(again.files === 1 && again.after === `${STARTS},${ENDS},${THROUGH}` && x.state() === SHOOTING, `${MODEL}: a tap after it: ${J(again)}, ${x.state()}`);
      toBulb(x);
      x.press('s1');
      ok(shutter(x) === BULB, `${MODEL}: MODE_SHUTTER ${shutter(x)}`);
      const b = tap(x, 1200, 600);
      ok(b.touches === 0 && b.files === 0 && b.after === '' && x.state() === SHOOTING, `${MODEL}: a finger held 1200 ms at BULB asks for no picture: ${J(b)}`);
      x.press('menu');
      ok(x.state() === MENU, `${MODEL}: MENU after it: ${x.state()}`);
    } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    const x = await open('no-touch-hold');
    try {
      x.s.set(MODE_RECVIEW, 10);
      const v = tap(x, 800, 1500);
      ok(v.files === 1 && v.before.includes('START_RECVIEW'), `${MODEL}, the mutant no-touch-hold: the rec view under the finger: ${J(v)}`);
    } catch (e) { ok(false, `${MODEL}, the mutant no-touch-hold: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

// [flag, name, part, the bodies it runs on (RELSEQ_BODIES)]
export const RELSEQ_PARTS = [['--units', 'S-RELSEQ, units', relseqUnits], ['--recview', 'the rec view\'s length', recviewSession],
  ['--selftimer', 'the self timer', selftimerSession], ['--bulb', 'BULB', bulbSession, BULB_BODIES], ['--series', 'a sequential drive, the brackets and a multiple exposure', seriesSession, [...RELSEQ_BODIES, 'E148']],
  ['--touch', 'the touch shutter\'s release', touchSession, BULB_BODIES]];
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  let n = 0;
  for (const [flag, name, fn, bodies] of RELSEQ_PARTS) {
    if (argv.length ? !argv.includes(flag) : bodies && !bodies.includes(process.env.OM_EMU_MODEL)) continue;
    const u = await fn();
    console.log(`${name}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
