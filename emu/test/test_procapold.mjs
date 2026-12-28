// Pro Capture under control camapp 1 (src/lab/camapp.mjs procap_start, series_start; src/lab/drive.mjs; docs/model-survey.md
// finding 209), on the older bodies that have it (E125, E129, E132, E134, E137, E139, E144, E145, E148):
//   procapOldUnits    (firmware-free) the frames from S1 on by lab time alone: how many are kept at S2, which ones, the
//                     frame under way, the frame limiter, S1 up without S2; the rate, the limit and the pre-shutter
//                     frames by Pro Capture's own settings; each frame's scene is the one at its own time
//   procapOldSession  (firmware: OM_EMU_MODEL, E139 by default) Pro Capture chosen (on E139 and E145 by the camera's own
//                     keys): S1 alone writes nothing, S1 then S2 writes the pre-shutter frames and one more from before
//                     S2, then those after it, numbered one after the other, in the sequential drive's callbacks; the
//                     frame limiter ends it; then a single picture. Control: the mutant procap-no-pre (no frame before
//                     S2) has none from before S2 (under camapp 3: test_takelive.mjs). On E139 (its drive) and E148
//                     (its menu setting) High Res Shot stops by name, under camapp 1 at S2 and under camapp 3 at its eight
//                     requests on a tripod and at S2 without one handheld, never with a single picture in its place
//   node emu/test/test_procapold.mjs [--units]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E139';
process.env.OM_EMU_CARD ??= 'off';

// E139 (interchangeable lens, limiter on, 60 frames a second), E145 (built-in lens, limiter off, 10 a second), E148
export const PROCAP_OLD_BODIES = ['E139', 'E145', 'E148'];
// High Res Shot: the drive 36, or the value 1 of MODE_PIXSHIFT_SR_MENU's group; MODE_PIXSHIFT_SR_HANDHELD's property
const HIGHRES = { E139: { drive: 36 }, E148: { menu: 771 } }, HANDHELD = 7729;
const J = JSON.stringify, SHOOTING = /^SS_COMMON\//, PROCAP_HIGH = 38, SINGLE = 0, MODE_RECVIEW = 19;
const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// to the drive's list, whose RIGHT goes on to the next entry (X)
const KEYS = { E139: { open: ['ok', 'down', 'down', 'down', 'down', 'right', 'up', 'ok'], close: 'ok' }, E145: { open: ['down'], close: 'ok' } };
const SERIES = 'START_SHOOTING_PICTURE,START_EXPOSE,START_THROUGH_IMAGE_PROCESS,END_EXPOSE,END_SHOOTING_PICTURE';

export async function procapOldUnits() {
  const { checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u;
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const rec = (more) => ({ take: 1, drive: 0, seconds: 2, cont: 2, silent: 1, highres: 0, procap: 1, ...more });
  const row = (n) => ({ speed: n, limit: [n + 1, n + 2], buffer: n + 3 });
  const ids = { drive: 7, records: new Map([[0, rec({ take: 0, procap: 0 })], [32, rec({ cont: 0, procap: 0 })], [38, rec()], [39, rec({ cont: 0 })]]),
    speed: { low: [41, 42], high: [43, 44] }, limit: { low: [null, null], high: [null, null] }, procap: { low: row(50), high: row(60) } };
  const stub = (v = {}, opts = {}) => {
    const c = Object.create(CamApp.prototype), t = { now: 0 }, all = { 7: 38, 42: 100, 50: 50, 51: 0, 52: 25, 53: 8, 60: 100, 61: 0, 62: 25, 63: 3, [MODE_RECVIEW]: 0, ...v };
    Object.assign(c, { log: [], posts: [], shots: [], views: new Map(), series: null, procap: null, procap_frames: 0, procap_dropped: 0, aebkt: null, release: 0, delivered: 0, timed: [], drive_ids: ids, t,
      shutter_sound: { open() { c.clicks = (c.clicks ?? 0) + 1; }, close() { c.clicks = (c.clicks ?? 0) + 1; } },
      s: { opts, pressed: new Set(['s1']), scene: null, mec: null, storage: null, lab: { lab_time: () => t.now, get: (id) => all[id] } },
      post_all(l) { c.posts.push([t.now / 1e6, ...l.map(([n]) => n)]); }, defers_to_end: () => false,
      expose_release() { c.release += 1; c.views.set(c.release, t.now / 1e6); }, record_picture(r = c.release) { c.shots.push([r, c.views.get(r)]); } });
    return c;
  };
  // S1 down at 0, S2 down from s2 to s2up ms (or not), S1 up at the end
  const run = (s2, s2up, end, v, opts, step = 10) => {
    const c = stub(v, opts);
    c.procap_start();
    for (let ms = step; ms <= end; ms += step) {
      c.t.now = ms * 1e6;
      if (ms === s2) { c.procap_run(); c.s.pressed.add('s2'); const pre = c.procap; c.procap = null; if (!pre) c.expose_release(); c.series_start(c.release_series(), pre); }
      if (ms === s2up) { c.s.pressed.delete('s2'); c.series.up = c.t.now; }
      if (ms === end) { c.s.pressed.clear(); c.procap_end(); }
      if (c.procap) c.procap_run();
      c.series_run();
    }
    return c;
  };
  // the scenes asked for, lab ms, by the release's own expose_release in slices longer than the interval
  const late = stub(), scenes = [];
  delete late.expose_release;
  late.s.scene_capture = (n, camera, ns) => { scenes.push((ns ?? late.t.now) / 1e6); return null; };
  late.procap_start();
  for (const ms of [250, 500]) { late.t.now = ms * 1e6; late.procap_run(); }
  late.s.pressed.add('s2');
  const kept = late.procap;
  late.procap = null;
  late.series_start(late.release_series(), kept);
  for (const ms of [750, 1000]) { late.t.now = ms * 1e6; late.series_run(); }
  ok(scenes.length > 8 && scenes.every((ms, i) => ms === 100 * i), `in slices of 250 ms, each frame's scene is the one at its own time: ${J(scenes)}`);
  const at = (c) => J(c.shots.map(([, ms]) => ms));
  const a = run(1050, 1250, 1500);
  ok(at(a) === '[700,800,900,1000,1100,1200]', `10 a second, 3 pre-shutter frames, S2 from 1050 to 1250 ms: four from before it, then those after: ${at(a)}`);
  ok(J(a.posts) === J([[1250, 'START_THROUGH_IMAGE_PROCESS', 'END_EXPOSE'], [1500, 'END_SHOOTING_PICTURE']]) && a.series === null, `the end as a sequential's: ${J(a.posts)}`);
  ok(a.procap_frames === 13 && a.procap_dropped === 9 && a.views.size === 6 && a.clicks === undefined, `the others given up with their views (two of them after S2, S1 still down), no click: ${a.procap_frames}, ${a.procap_dropped}, ${a.views.size}, ${a.clicks}`);
  const b = run(200, 210, 400);
  ok(at(b) === '[0,100,200]', `S2 at 200 ms: only the frames there are, the one under way whole: ${at(b)}`);
  // S2 again with S1 kept: a new buffer from the series' end on
  const two = stub(), s2 = (down) => { if (down) { two.procap_run(); two.s.pressed.add('s2'); const pre = two.procap; two.procap = null; two.series_start(two.release_series(), pre); } else { two.s.pressed.delete('s2'); two.series.up = two.t.now; } };
  two.procap_start();
  for (let ms = 10; ms <= 1500; ms += 10) {
    two.t.now = ms * 1e6;
    if (ms === 550 || ms === 1050) s2(true);
    if (ms === 560 || ms === 1060) s2(false);
    if (two.procap) two.procap_run();
    two.series_run();
  }
  ok(at(two) === '[200,300,400,500,700,800,900,1000]' && two.procap?.kept.length === 4, `S2 at 550 and 1050 ms with S1 kept: ${at(two)}, ${two.procap?.kept.length} kept since`);
  const lone = run(null, null, 1000);
  ok(lone.shots.length === 0 && lone.posts.length === 0 && lone.views.size === 0 && lone.procap === null, `S1 alone: ${J(lone.shots)}, ${lone.views.size} views`);
  const lim = run(1000, 1900, 2000, { 61: 1, 62: 6 });
  ok(lim.shots.length === 6 && J(lim.posts[0]?.[0]) === '1900', `the frame limiter at 6 counts the kept ones too: ${at(lim)}`);
  const few = run(1000, 1900, 2000, { 61: 1, 62: 2 });
  ok(few.shots.length === 2 && few.views.size === 2 && few.shots.every(([, ms]) => ms < 1000), `the limiter below the pre-shutter frames: ${at(few)}, ${few.views.size} views`);
  const none = run(1050, 1250, 1500, {}, { mutant: 'procap-no-pre' });
  ok(none.shots.length > 0 && none.shots.every(([, ms]) => ms >= 1050), `the mutant procap-no-pre: ${at(none)}`);
  const other = stub({ 7: 32 });
  other.procap_start();
  ok(other.procap === null && other.release === 0, 'another sequential drive exposes nothing at S1');
  const series = (v) => { try { return stub(v).release_series(); } catch (e) { return e.message; } };
  ok(J(series({ 61: 1 })) === '{"ms":100,"left":25,"keep":4}' && series({ 7: 39 }).ms === 200 && series({ 7: 39 }).keep === 9 && series({ 7: 32 }).keep === undefined, `Pro Capture's own settings by its row: ${J([series({ 61: 1 }), series({ 7: 39 }), series({ 7: 32 })])}`);
  ok(/no rate$/.test(series({ 60: 0 })), `no speed: ${J(series({ 60: 0 }))}`);
  return u;
}

export async function procapOldSession() {
  const { openRelease, checker } = await import('./test_relseq.mjs'), { setGroup } = await import('./test_seqframes.mjs');
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const open = async (mutant, keys) => {
    const x = await openRelease(mutant), { lab } = x.s;
    for (const k of START_PROMPT[MODEL] ?? []) x.press(k);
    x.ids = driveIds(lab.image);
    x.s.set(MODE_RECVIEW, 0);
    x.edge = (k, a, ms) => { x.pl.run_input({ type: 'key', id: k, action: a }); x.idle(ms); };
    x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
    const drive = () => lab.get(x.ids.drive);
    if (keys) {
      for (const k of keys.open) x.press(k, 500);
      for (let k = 0; k < 10 && drive() !== PROCAP_HIGH; k++) x.press('right', 400);
      x.press(keys.close, 800);
    } else { setGroup(x.s, x.ids.drive, PROCAP_HIGH); x.cam.pump(); x.idle(300); }
    ok(drive() === PROCAP_HIGH && SHOOTING.test(x.state()), `${MODEL}: Pro Capture ${keys ? 'chosen by the camera\'s own keys' : 'set'}: the drive ${drive()}, ${x.state()}`);
    x.series = x.cam.release_series();
    const own = x.cam.series_start.bind(x.cam);
    x.cam.series_start = (series, pre) => { x.kept = pre?.kept.length ?? 0; return own(series, pre); };
    return x;
  };
  const seen = (x) => x.posts.map(([, n]) => n).join();
  // S1 for s1 ms, then S2 for s2: the files, each with its capture's lab time, and those begun before S2
  const shoot = (x, s1, s2) => {
    const n = x.cam.images.length;
    x.kept = 0;
    x.edge('s1', 'down', s1); x.focus = seen(x); x.posts.length = 0;
    const t = x.s.lab.lab_time();
    x.edge('s2', 'down', s2); x.edge('s2', 'up', 100); x.edge('s1', 'up', 600);
    const kept = x.kept;
    const l = x.cam.images.slice(n).map((im) => ({ number: im.number, file: im.file, ns: x.cam.views.get(im.release)?.capture.lab_ns }));
    return Object.assign(l, { kept, before: l.filter((f) => f.ns < t).length, text: `${l.length} files, ${kept} kept at S2, ${l.filter((f) => f.ns < t).length} from before it` });
  };
  const consecutive = (l) => l.every((f, k) => f.file && f.number === l[0].number + k && (k === 0 || f.ns >= l[k - 1].ns));
  const x = await open(undefined, KEYS[MODEL]);
  try {
    const { ms, left, keep } = x.series, rate = `${(1000 / ms).toFixed(0)} a second, ${keep - 1} pre-shutter frames, the limit ${left}`;
    const focus = x.cam.half_af() ? 'START_FOCUS,END_FOCUS' : '';                  // (E134's S1 runs no AF)
    x.posts.length = 0;
    x.edge('s1', 'down', 1500); x.edge('s1', 'up', 600);
    ok(x.cam.images.length === 0 && seen(x) === focus && x.cam.procap_frames > keep && x.cam.procap_dropped === x.cam.procap_frames && x.cam.views.size === 0,
      `${MODEL}: S1 alone: ${x.cam.images.length} files, ${x.cam.procap_frames} frames exposed and given up, ${x.cam.views.size} views; ${seen(x)}`);
    x.posts.length = 0;
    const l = shoot(x, 2000, 200), after = Math.min(200 / ms, left - keep);
    ok(l.kept === keep && l.before >= keep - 2 && l.before <= keep + 1 && l.length - keep >= Math.floor(after) - 1 && l.length <= Math.min(left, keep + Math.ceil(after) + 2) && consecutive(l), `${MODEL} (${rate}): S1 2 s, S2 0.2 s: ${l.text}, ${l[0]?.file?.path} on`);
    ok(x.focus === focus && seen(x) === SERIES && SHOOTING.test(x.state()), `${MODEL}: the callbacks: ${x.focus}; ${seen(x)}; ${x.state()}`);
    const long = shoot(x, 2000, 1500);
    ok(left === Infinity ? Math.abs(long.length - keep - 1500 / ms) <= 2 : long.length === left, `${MODEL}: S2 held 1.5 s: ${long.text}`);
    setGroup(x.s, x.ids.drive, SINGLE); x.cam.pump(); x.idle(300);
    const one = shoot(x, 500, 60);
    ok(one.length === 1 && one.kept === 0 && x.cam.procap === null, `${MODEL}: the drive at single again: ${one.text}`);
    x.press('play', 1500);
    ok(/^SS_PLAY_/.test(x.state()), `${MODEL}: PLAY after it: ${x.state()}`);
  } catch (e) { ok(false, `${MODEL}: ${String(e.stack).slice(0, 700)}`); }
  x.close();
  const y = await open('procap-no-pre');
  try {
    const l = shoot(y, 1500, 200);
    ok(l.length > 0 && l.before === 0 && l.kept === 0, `${MODEL}, the mutant procap-no-pre: ${l.text}`);
  } catch (e) { ok(false, `${MODEL}, the mutant procap-no-pre: ${e.message.slice(0, 400)}`); }
  y.close();
  if (!HIGHRES[MODEL]) return u;
  const { settingIds } = await import('../src/lab/drive.mjs');
  for (const [camapp, hand, want] of [['1', 1, /S-RELSEQ: High Res Shot .* is not modelled in its handheld form/], ['3', 0, /S-TAKEPIC: TAKE_EXEC .* cmd 11 .*High Res Shot .* is not modelled under control camapp 3/],
    ['3', 1, /S-TAKEPIC: S2: High Res Shot .* asked for no picture/]]) {
    const h = await openRelease(undefined, { camapp });
    let why = null;
    try {
      const S = h.s.constructor, budget = S.SET_HOOKS, { drive, menu } = HIGHRES[MODEL];
      S.SET_HOOKS = 1e6;
      setGroup(h.s, menu ?? driveIds(h.s.lab.image).drive, drive ?? 1);
      h.s.set(settingIds(h.s.lab.image)(HANDHELD), hand);
      S.SET_HOOKS = budget;
      h.cam.pump(); h.idle(500);
      h.press('menu', 1200); h.press('menu', 1500);
      for (const [k, ms] of [['s1', 1200], ['s2', 400]]) { h.pl.run_input({ type: 'key', id: k, action: 'down' }); h.idle(ms); }
    } catch (err) { why = err.message; }
    ok(want.test(why ?? '') && h.cam.images.length === 0, `${MODEL}, camapp ${camapp}, High Res Shot, handheld ${hand}: ${String(why).slice(0, 300)}, ${h.cam.images.length} files`);
    h.close();
  }
  return u;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [name, fn] of process.argv.includes('--units') ? [['units', procapOldUnits]] : [['units', procapOldUnits], [process.env.OM_EMU_MODEL, procapOldSession]]) {
    const r = await fn();
    console.log(`Pro Capture under camapp 1, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
