// S-RELSEQ's sequential drive and AE bracket under control camapp 1 (src/lab/camapp.mjs series_start, aebkt_sync;
// src/lab/drive.mjs; docs/model-survey.md finding 185), on the bodies whose sequence of their own does not run:
//   seqOldUnits    (firmware-free) the series' frames by lab time alone: the interval, S2 up between and in a frame, the
//                  frame limiter, S1 kept; the rate, the limit and the refusals by the settings; the bracket's place
//   seqOldSession  (firmware: OM_EMU_MODEL, E144 by default) with the drive at sequential S2 held for 1 s writes the
//                  files the speed setting gives, numbered one after the other, a short press one, in E143's order of
//                  callbacks; S2 again with S1 kept goes on in the same START_SHOOTING_PICTURE; half the speed, half
//                  the files; the speed settings are the ones of their names (speedsNamed). An AE bracket of 3 frames,
//                  S2 held: three files, 0, -1 and +1 EV by their Exif and by the scene's capture, and no more; three
//                  short presses take the same three; then a single picture at the plan's own exposure and PLAY; a
//                  MODE_AUTOBKT left at the bracket with the switch off takes one picture; on the bodies of AP the
//                  bracket chosen by the camera's own keys takes the three, and one with the dial off AP. (The
//                  white-balance and ISO brackets are REC_IMAGE's: test_recimage_old.mjs.) Controls: the mutant
//                  no-aebkt (the properties not written) takes the bracket's S2 at one exposure and on past 3; the
//                  mutant series-single takes one picture
//   node emu/test/test_seq_old.mjs [--units]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';

// E144 (E143's GUI), E130 (its 5.0 image) and E118 with MODE_AUTOBKT, E148 without it, E145 (whose application defers
// an event until END_SHOOTING_PICTURE, and whose bracket switch is 606)
export const SEQ_OLD_BODIES = ['E144', 'E130', 'E118', 'E148', 'E145'];
const J = JSON.stringify, SHOOTING = /^SS_COMMON\//, SEQUENTIAL = 11, SINGLE = 0, MODE_RECVIEW = 19, AE_3F_1EV = 6;
// the mode dial's place of AP on the bodies whose AP has AE Bracketing: OK, RIGHT to the eighth title, OK (X)
const AP = { E130: 2, E133: 7, E140: 2, E142: 8 };
// the date and time setting at the start, which S1 does not leave
const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
const START = 'START_SHOOTING_PICTURE,START_EXPOSE', SHUT = 'START_THROUGH_IMAGE_PROCESS,END_EXPOSE', END = 'END_SHOOTING_PICTURE';

// The four speed settings of driveIds, which finds them by their properties, against the body's own names (block 2), on
// the bodies whose names tell them: E145, E142 and E140 have no name table, E129's and E132's lack these, and E137's
// gives ids its descriptor DB does not confirm
export const SPEEDS_NAMED = ['E144', 'E148', 'E139', 'E134', 'E125', 'E133', 'E130', 'E118'];
const SPEED_NAMES = { low: ['MODE_CONTINUE_TAKE_SPEED_LOW', 'MODE_ELECTRIC_SHUTTER_SPEED_LOW'], high: ['MODE_CONTINUE_TAKE_SPEED_HIGH', 'MODE_ELECTRIC_SHUTTER_SPEED_HIGH'] };
export async function speedsNamed(ids, model, ok) {
  if (!SPEEDS_NAMED.includes(model)) return;
  const { settingNames } = await import('../host/setnames.mjs'), names = settingNames(model);
  const want = Object.fromEntries(Object.entries(SPEED_NAMES).map(([row, l]) => [row, l.map((n) => names.id(n))]));
  ok(J(ids.speed) === J(want), `${model}: the speed settings ${J(ids.speed)}, by their names ${J(want)}`);
}

export async function seqOldUnits() {
  const { checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u;
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const stub = (more = {}) => {
    const c = Object.create(CamApp.prototype), t = { now: 0 };
    Object.assign(c, { log: [], posts: [], shots: [], series: null, aebkt: null, aebkt_frames: 0, release: 1, delivered: 0, shutter_sound: null, takepic_due: null, recording: null, timed: [], timer: null, bulb: null, t,
      s: { opts: {}, pressed: new Set(['s1', 's2']), scene: null, mec: null, storage: null, lab: { lab_time: () => t.now, get: (id) => (id === MODE_RECVIEW ? 0 : NaN) } },
      post_all(l, picture) { c.posts.push([t.now / 1e6, ...l.map(([n]) => n), picture]); }, defers_to_end: () => false, record_picture() { c.shots.push(Math.round(t.now / 1e6)); }, expose_release() { c.release += 1; } }, more);
    return c;
  };
  // S2 down at 0, up at s2 ms, S1 up at s1 ms, the lab's slices of step ms; what is posted and when a picture is taken
  const run = (series, s2, s1, step = 10, more = {}) => {
    const c = stub(more);
    c.series_start(series);
    for (let ms = step; ms <= 1500; ms += step) {
      c.t.now = ms * 1e6;
      if (ms >= s2 && c.series?.up === null) { c.s.pressed.delete('s2'); c.series.up = s2 * 1e6; }
      if (ms >= s1) c.s.pressed.delete('s1');
      c.series_run();
    }
    return c;
  };
  const a = run({ ms: 100, left: Infinity }, 350, 600);
  ok(J(a.shots) === '[10,110,210,310]' && a.release === 4 && a.series === null, `100 ms a frame, S2 up at 350 ms: pictures at ${a.shots} ms, ${a.release} releases`);
  ok(J(a.posts) === J([[350, 'START_THROUGH_IMAGE_PROCESS', 'END_EXPOSE', false], [600, END, false]]), `S1 up at 600 ms ends it, without a picture of its own: ${J(a.posts)}`);
  const d = run({ ms: 100, left: Infinity }, 350, 600, 10, { defers_to_end: () => true });
  ok(J(d.shots) === J(a.shots) && J(d.posts) === J([[600, 'START_THROUGH_IMAGE_PROCESS', 'END_EXPOSE', END, false]]), `where the application defers to END_SHOOTING_PICTURE all three wait for S1: ${J(d.posts)}`);
  const b = run({ ms: 100, left: Infinity }, 20, 20);
  ok(b.shots.length === 1 && J(b.posts) === J([[20, 'START_THROUGH_IMAGE_PROCESS', 'END_EXPOSE', END, false]]), `a short press: ${b.shots.length} picture, ${J(b.posts)}`);
  const slow = run({ ms: 100, left: Infinity }, 350, 600, 200);
  ok(slow.shots.length === 4, `slices of 200 ms lose no frame and add none: ${slow.shots.length}`);
  const lim = run({ ms: 100, left: 3 }, 900, 900);
  ok(J(lim.shots) === '[10,110,210]' && lim.posts[0][0] === 900, `the frame limiter at 3, S2 held on: ${lim.shots}, the end at ${lim.posts[0]?.[0]} ms`);
  const long = run({ ms: 100, left: Infinity }, 450, 450, 10, { frame_open: () => 0.25 });
  ok(J(long.shots) === '[250,500]' && long.posts[0][0] === 500, `an exposure of 250 ms: the next frame at its end, the last one whole: ${long.shots}, ${J(long.posts[0])}`);
  // a touch release: no key is down, the finger holds both stages till its lift (camapp.mjs touch_release)
  const tap = (opts) => {
    const c = stub({ touch_held: true });
    c.s.opts = opts;
    c.s.pressed.clear();
    c.series_start({ ms: 100, left: Infinity });
    for (let ms = 10; ms <= 600; ms += 10) {
      c.t.now = ms * 1e6;
      if (ms === 350) { c.touch_held = false; if (c.series?.up === null) c.series.up = c.t.now; }
      c.series_run();
    }
    return c;
  };
  const touch = tap({}), alone = tap({ mutant: 'no-touch-hold' });
  ok(J(touch.shots) === '[10,110,210,310]' && J(touch.posts) === J([[350, 'START_THROUGH_IMAGE_PROCESS', 'END_EXPOSE', END, false]]) && touch.series === null && alone.shots.length === 1,
    `the finger on the panel holds a series: pictures at ${touch.shots} ms, ${J(touch.posts)}; the mutant no-touch-hold ${alone.shots.length}`);
  const held = stub();
  held.series_start({ ms: 100, left: Infinity });
  ok(!held.standby() && !held.end_rest(), 'a series is a release under way (standby, end_rest)');
  held.s.pressed.clear();
  ok(!held.standby() && !held.end_rest(), '... also with both keys up');

  // the settings: ids 7 the drive, 41.. the speeds, 51.. the limiter, 30 and 31 the AE bracket, 60 and 61 another one
  const rec = (more) => ({ take: 1, drive: 0, seconds: 2, cont: 0, silent: 0, highres: 0, procap: 0, ...more });
  const ids = { drive: 7, highres: 8, records: new Map([[0, rec({ take: 0 })], [11, rec()], [1, rec({ cont: 2 })], [32, rec({ silent: 1 })], [36, rec({ cont: 2, highres: 1 })], [37, rec({ cont: 3 })]]),
    speed: { low: [41, 42], high: [43, 44] }, limit: { low: [[51, 52], null], high: [null, null] },
    bracket: { ae: 30, menu: 31, auto: 5, frames: new Map([[4, { count: 3, step: 85 }]]) }, others: [['MODE_BRACKET_WB', 60, 61]] };
  const at = (v, opts = {}, more = {}) => {
    const c = stub({ drive_ids: ids, ...more }), all = { 7: 0, 8: 0, 41: 50, 42: 100, 43: 100, 44: 200, 51: 0, 52: 25, 30: 0, 31: 0, 5: 0, 60: 0, 61: 0, ...v };
    c.wrote = [];
    Object.assign(c.s, { opts, storage: opts.rec ? { rec: { image: {} } } : null });
    Object.assign(c.s.lab, { get: (id) => all[id], call: (_f, r) => { c.wrote.push([r.d0, r.a1]); } });
    c.expose = () => {};
    c.all = all;
    return c;
  };
  const tried = (f) => { try { return f() ?? null; } catch (e) { return e.message; } };
  const series = (v, opts) => tried(() => at(v, opts).release_series());
  ok(series({}) === null && series({ 7: 11 }).ms === 200 && series({ 7: 1 }).ms === 100 && series({ 7: 32 }).ms === 100 && series({ 7: 11 }).left === Infinity, `the interval by the drive and its speed: ${J([series({}), series({ 7: 11 }), series({ 7: 1 }), series({ 7: 32 })])}`);
  ok(series({ 7: 11, 51: 1 }).left === 25 && series({ 7: 32, 51: 1 }).left === Infinity && series({ 7: 11 }, { mutant: 'series-single' }) === null, 'the frame limiter where it is on; the mutant series-single');
  ok(/High Res Shot .* is not modelled(: no card model.*)?$/.test(series({ 7: 36 })) && /MODE_CONTINUE_TAKE 3 .* is not modelled$/.test(series({ 7: 37 })) && /no rate$/.test(series({ 7: 11, 41: 0 })),
    `what is refused: ${J([series({ 7: 36 }), series({ 7: 37 }), series({ 7: 11, 41: 0 })])}`);
  ok(/High Res Shot \(MODE_PIXSHIFT_SR\) \(setting 8 at 1\) is not modelled(: no card model.*)?$/.test(series({ 8: 1 })), `High Res Shot in effect without its drive (E148): ${J(series({ 8: 1 }))}`);
  const refused = (v, opts) => tried(() => at(v, opts).release_refused());
  ok(refused({}) === null && refused({ 30: 4, 31: 1, 5: 4 }) === null && refused({ 61: 2 }) === null, 'an AE bracket, and a menu row with the switch off, are not refused');
  ok(/MODE_AUTOBKT, setting 5, at 30\) is not modelled/.test(refused({ 5: 30 })) && /MODE_BRACKET_WB \(setting 60\) at 1/.test(refused({ 60: 1 })) && /MODE_BRACKET_WB in the bracket menu \(setting 61\) at 2/.test(refused({ 61: 2, 31: 1 })),
    `the others are: ${J([refused({ 5: 30 }), refused({ 60: 1 }), refused({ 61: 2, 31: 1 })])}`);
  ok(refused({ 60: 1 }, { rec: true }) === null, 'the white-balance bracket is REC_IMAGE\'s where its task runs');
  // the bracket's properties and its place
  const k = at({ 30: 4, 31: 1 });
  k.aebkt_sync();
  const first = J(k.wrote);
  k.wrote.length = 0;
  k.aebkt_sync();
  const again = k.wrote.length, ends = [0, 1, 2, 3].map(() => [k.aebkt_next(), k.aebkt.at]);
  ok(first === J([[34289, 1], [33409, 3], [33002, 85], [33425, 0]]) && again === 0, `the bracket's properties once: ${first}, ${again}`);
  ok(J(ends) === J([[false, 1], [false, 2], [true, 0], [false, 1]]) && k.aebkt_frames === 4, `its place after each picture: ${J(ends)}`);
  k.all[31] = 0; k.all[5] = 4; k.wrote.length = 0;
  k.aebkt_sync();
  ok(k.aebkt === null && J(k.wrote) === J([[34289, 0], [33409, 0], [33002, 0], [33425, 0]]) && k.aebkt_next() === false, `the bracket off: ${J(k.wrote)}`);
  k.all[31] = 1; k.aebkt_sync(); k.wrote.length = 0; k.all[31] = 0; k.all[5] = 30; k.aebkt_sync();
  ok(J(k.wrote) === J([[33425, 0]]), `... at HDR since: MODE_AUTOBKT left: ${J(k.wrote)}`);
  // the application's own bracket, in MODE_AUTOBKT with MODE_BRACKET_AE at 0; one the lab wrote ends with
  // MODE_BRACKET_AE; one left of an earlier session with the switch off is taken back, and is no bracket
  const app = at({ 31: 1, 5: 4 });
  app.aebkt_sync();
  const taken = J([app.aebkt, tried(() => app.release_refused())]);
  app.all[31] = 0; app.all[5] = 0; app.aebkt_sync();
  ok(taken === '[{"count":3,"step":85,"at":0,"lent":false},null]' && app.aebkt === null, `the application's own AE bracket: ${taken}, then ${J(app.aebkt)}`);
  const lent = at({ 30: 4, 31: 1 });
  lent.aebkt_sync(); lent.all[5] = 4; lent.all[30] = 0; lent.wrote.length = 0; lent.aebkt_sync();
  ok(lent.aebkt === null && J(lent.wrote) === J([[34289, 0], [33409, 0], [33002, 0], [33425, 0]]), `the lab's own write ends with MODE_BRACKET_AE: ${J([lent.aebkt, lent.wrote])}`);
  const left = at({ 30: 4, 5: 4 });
  left.aebkt_sync();
  ok(left.aebkt === null && tried(() => left.release_refused()) === null && J(left.wrote) === J([[34289, 0], [33409, 0], [33002, 0]]), `left of an earlier session, the switch off: ${J(left.wrote)}`);
  ok(/MODE_AUTOBKT, setting 5, at 30/.test(refused({ 31: 1, 5: 30 })), 'HDR\'s value with the switch on is refused');
  const own = at({ 30: 4 }, {}, { drive_ids: { ...ids, bracket: { ...ids.bracket, menu: null, auto: null } } });
  own.aebkt_sync(); own.aebkt_next();
  ok(J(own.wrote) === J([[25841, 0], [25841, 1]]), `without MODE_AUTOBKT its place alone: ${J(own.wrote)}`);
  return u;
}

export async function seqOldSession() {
  const { openRelease, checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const open = async (mutant, live = false) => {
    const x = await openRelease(mutant);
    for (const k of START_PROMPT[MODEL] ?? []) x.press(k);
    x.ids = driveIds(x.s.lab.image);
    x.s.set(MODE_RECVIEW, 0);
    // (the keys as the player gives them: with S-SCENE's capture at S2 and S-EXPOSE's plan after each)
    x.edge = (k, a, ms) => { x.pl.run_input({ type: 'key', id: k, action: a }); x.idle(ms); };
    if (live) x.pl.run_input({ type: 'scene', change: { liveview: true } });
    return x;
  };
  const wide = (x, f) => { const S = x.s.constructor, budget = S.SET_HOOKS; S.SET_HOOKS = 200000; try { f(); } finally { S.SET_HOOKS = budget; } x.cam.pump(); x.idle(300); };
  const group = (x, id, value) => {
    const { lab } = x.s, sim = lab.sim, d = lab.descriptor(id).address, size = sim.u32(d + 12) >>> 16, n = (sim.u32(d + 12) & 0xffff) / size;
    const k = Array.from({ length: n }, (_, i) => sim.u32(sim.u32(d + 8) + 4 * i)).indexOf(value);
    wide(x, () => x.s.set_group(id, Array.from({ length: size / 4 }, (_, i) => sim.u32(sim.u32(d + 4) + size * k + 4 * i) >>> 0)));
  };
  const bracket = (x, value) => { group(x, x.ids.bracket.ae, value); if (x.ids.bracket.menu !== null) wide(x, () => x.s.set(x.ids.bracket.menu, value ? 1 : 0)); };
  // the pictures on the card from the n-th on: [number, exposure time / F^2], by the independent readers
  const files = (x) => x.cam.images.length;
  const taken = (x, n) => x.cam.images.slice(n).map((im) => {
    const v = openVolume((lba, c) => x.s.storage.card.read(lba, c)), e = readExif(v.data(v.find(im.file.path.split('\\').slice(1).join('/')))).exif, q = (t) => { const [a, b] = e.get(t); return a / b; };
    const c = x.cam.views.get(im.release)?.capture;
    return { number: im.number, t: q(0x829A), N: q(0x829D), cap: c && { t: c.shutter_s * c.iso, N: c.aperture } };   // (with its ISO: the first capture is at the scene's own)
  });
  const seen = (x) => x.posts.map(([, n]) => n).join();
  const press = (x, ms, after = 600) => {
    const n = files(x);
    x.edge('s1', 'down', 200); x.posts.length = 0;
    x.edge('s2', 'down', ms); x.edge('s2', 'up', 60); x.edge('s1', 'up', after);
    return taken(x, n);
  };
  const consecutive = (l) => l.every((f, k) => f.number === l[0].number + k);
  const ev = (f, of) => Math.log2((f.t / (f.N * f.N)) / (of.t / (of.N * of.N)));
  const list = (l) => l.map((f) => `${f.number}: ${f.t.toPrecision(3)} s F${f.N}`).join(', ');
  {
    const x = await open(undefined, true);
    try {
      ok(x.s.scene?.liveview === true, `${MODEL}: the live view on`);
      await speedsNamed(x.ids, MODEL, ok);
      ok(x.s.lab.get(x.ids.bracket.menu ?? x.ids.bracket.ae) === 0, `${MODEL}: the bracket off at the start (${J(x.ids.bracket.menu)})`);
      group(x, x.ids.drive, SEQUENTIAL);
      const r = x.ids.records.get(SEQUENTIAL), id = x.ids.speed[r.cont === 0 ? 'low' : 'high'][r.silent], speed = x.s.lab.get(id);
      const one = press(x, 40);
      ok(one.length === 1 && seen(x) === [START, SHUT, END].join() && SHOOTING.test(x.state()), `${MODEL}: a short press: ${list(one)}; ${seen(x)}; ${x.state()}`);
      const many = press(x, 1000), want = speed / 10;
      ok(many.length > 2 && Math.abs(many.length - want) <= 1 && consecutive(many) && many[0].number === one[0].number + 1, `${MODEL}: S2 held 1 s at ${speed / 10} frames a second (setting ${id}): ${list(many)}`);
      ok(many.every((f) => f.t === one[0].t && f.N === one[0].N) && seen(x) === [START, SHUT, END].join() && SHOOTING.test(x.state()), `${MODEL}: one exposure, one START_EXPOSE: ${seen(x)}; ${x.state()}`);
      // the same at half the speed, by the allowed value nearest to it; where the list has none so low (E145: 5 a second at
      // the start, 10 the least that can be set) at twice. (E130's 4.8 at the start is not in its list either)
      const keys = x.s.lab.descriptor(id).keys, nearest = (v) => keys.reduce((a, k) => (Math.abs(k - v) < Math.abs(a - v) ? k : a));
      const half = nearest(speed / 2), other = half < 0.7 * speed ? half : nearest(2 * speed), ratio = other / speed;
      wide(x, () => x.s.set(id, other));
      const again = press(x, 1000);
      ok((ratio < 0.7 || ratio > 1.4) && again.length > 1 && Math.abs(again.length - other / 10) <= 1 && consecutive(again) && (ratio < 1 ? again.length < many.length : again.length > many.length), `${MODEL}: S2 held 1 s at ${other / 10} frames a second: ${list(again)}, ${many.length} files at ${speed / 10}`);
      wide(x, () => x.s.set(id, nearest(speed)));
      // S1 kept between two presses of S2; then the rec view after the series
      const n = files(x);
      x.edge('s1', 'down', 200); x.posts.length = 0;
      x.edge('s2', 'down', 40); x.edge('s2', 'up', 300); x.edge('s2', 'down', 40); x.edge('s2', 'up', 300);
      const kept = seen(x);
      x.edge('s1', 'up', 600);
      // (E145's and E132's application spins from END_EXPOSE to END_SHOOTING_PICTURE: there each series ends whole, camapp.mjs DEFERS_TO_END)
      const [want1, want2] = ['E145', 'E132'].includes(MODEL) ? [[START, SHUT, END, START], [SHUT, END]] : [[START, SHUT, 'START_EXPOSE', SHUT], [END]];
      ok(files(x) === n + 2 && kept === want1.join() && seen(x) === `${kept},${want2}` && SHOOTING.test(x.state()), `${MODEL}: S2 twice with S1 kept: ${files(x) - n} pictures, ${seen(x)}; ${x.state()}`);
      x.s.set(MODE_RECVIEW, 5);
      press(x, 40, 1200);
      ok(seen(x) === [START, SHUT, END, 'START_RECVIEW,END_RECVIEW,START_THROUGH_IMAGE_PROCESS'].join() && SHOOTING.test(x.state()), `${MODEL}: the rec view once, at the end: ${seen(x)}; ${x.state()}`);
      x.s.set(MODE_RECVIEW, 0);
      if (x.ids.bracket.menu !== null) {                       // (on E148 the AE group alone is the bracket)
        group(x, x.ids.bracket.ae, AE_3F_1EV);
        const off = press(x, 40);
        ok(off.length === 1 && x.cam.aebkt === null && x.s.lab.get(x.ids.bracket.menu) === 0, `${MODEL}: a bracket set but switched off: ${list(off)}`);
      }
      // the AE bracket: S2 held takes its frames and no more, a short press each time one
      bracket(x, AE_3F_1EV);
      const held = press(x, 1500);
      const evs = (l) => l.map((f) => `${ev(f, one[0]).toFixed(2)}/${f.cap && one[0].cap ? ev(f.cap, one[0].cap).toFixed(3) : '-'}`).join(' '), near = (l) => l.length === 3 && [0, -1, 1].every((v, k) => Math.abs(ev(l[k], one[0]) - v) < 0.4 && Math.abs(ev(l[k].cap, one[0].cap) - v) < 0.05);   // (the Exif's F-number and time are in steps of 1/3 EV)
      ok(near(held) && consecutive(held) && SHOOTING.test(x.state()), `${MODEL}: an AE bracket 3F 1 EV with S2 held 1.5 s: ${list(held)} (${evs(held)} EV), ${x.state()}`);
      const each = [0, 1, 2].map(() => press(x, 40)), flat = each.flat();
      ok(each.every((l) => l.length === 1) && near(flat), `${MODEL}: three short presses: ${list(flat)} (${evs(flat)} EV)`);
      ok(x.pl.stand_ins_in_use().includes('S-AEBKT'), `${MODEL}: S-AEBKT listed`);
      press(x, 40);                                                                 // (the next bracket left at its second frame)
      bracket(x, 0);
      group(x, x.ids.drive, SINGLE);
      const last = press(x, 600);
      ok(last.length === 1 && last[0].t === one[0].t && last[0].N === one[0].N && seen(x) === `${START},END_EXPOSE,${END},START_THROUGH_IMAGE_PROCESS`, `${MODEL}: the bracket off, a single picture at the plan's exposure: ${list(last)}; ${seen(x)}`);
      if (x.ids.bracket.auto !== null) {                       // what S-NVRAM keeps of the lab's write, the switch off since
        group(x, x.ids.bracket.auto, AE_3F_1EV);
        const after = press(x, 40);
        ok(after.length === 1 && x.s.lab.get(x.ids.bracket.auto) === 0, `${MODEL}: MODE_AUTOBKT left at the bracket, the switch off: ${list(after)}, then ${x.s.lab.get(x.ids.bracket.auto)}`);
      }
      if (AP[MODEL] !== undefined) {                           // AE Bracketing by the camera's own keys, and the dial back
        const keys = [...new Array(7).fill('right'), 'ok'], b = x.ids.bracket, now = () => [b.menu, b.ae, b.auto].map((i) => x.s.lab.get(i));
        const dial = (value) => { x.pl.run_input({ type: 'switch', id: 'mode_dial', value }); x.idle(1500); };
        dial(AP[MODEL]); x.press('ok', 800);
        for (const k of keys) x.press(k, 800);
        const set = now(), three = press(x, 1500), rel = three.map((f) => ev(f, three[0]));
        ok(J(set) === J([1, 0, AE_3F_1EV]) && three.length === 3 && consecutive(three) && [0, -1, 1].every((v, k) => Math.abs(rel[k] - v) < 0.4), `${MODEL}: AP's AE Bracketing by the keys: the switch, MODE_BRACKET_AE and MODE_AUTOBKT at ${set}; S2 held: ${list(three)} (${rel.map((v) => v.toFixed(2))} EV)`);
        dial(1);
        const single = press(x, 600);
        ok(single.length === 1 && x.s.lab.get(b.menu) === 0 && x.s.lab.get(b.auto) === 0, `${MODEL}: the dial off AP, S2 held: ${list(single)}, the three at ${now()}`);
      }
      x.press('play', 1500);
      ok(/^SS_PLAY_/.test(x.state()), `${MODEL}: PLAY after it: ${x.state()}`);
    } catch (e) { ok(false, `${MODEL}: ${String(e.stack).slice(0, 700)}`); }
    x.close();
  }
  for (const [mutant, what, check] of [['no-aebkt', 'the bracket\'s S2 at one exposure, on past its 3 frames', (l) => l.length > 3 && l.every((f) => f.t === l[0].t && f.N === l[0].N)],
    ['series-single', 'one single picture', (l) => l.length === 1]]) {
    const x = await open(mutant);
    try {
      bracket(x, AE_3F_1EV);
      group(x, x.ids.drive, SEQUENTIAL);
      const l = press(x, 1500);
      ok(check(l), `${MODEL}, the mutant ${mutant}: ${what}: ${list(l)}`);
    } catch (e) { ok(false, `${MODEL}, the mutant ${mutant}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [name, fn] of process.argv.includes('--units') ? [['units', seqOldUnits]] : [['units', seqOldUnits], [process.env.OM_EMU_MODEL, seqOldSession]]) {
    const r = await fn();
    console.log(`the sequential drive and the AE bracket under camapp 1, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
