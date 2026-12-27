// HDR bracketing on the bodies before the OM-1 (src/lab/camapp.mjs hdr_set, S-AEBKT, S-RELSEQ's series and
// takepic_open_run; src/lab/drive.mjs; docs/model-survey.md finding 207):
//   hdrOldUnits    (firmware-free) which bracket the settings are, its properties and place, and the series that runs
//                  to its last frame after a short press; HDR1 and HDR2, and a bracketing the application has not
//                  taken, refused
//   hdrOldSession  (firmware: OM_EMU_MODEL, E144 by default) with MODE_BRACKET_HDR at 3, 5 and 7 frames of 2 EV and 3
//                  of 3 EV one short press of S2 writes a file a frame, numbered one after the other, each at its own
//                  exposure by the scene's capture and (to the Exif's thirds) by its Exif; S2 held takes no more; the
//                  setting off, a single picture as before; PLAY; control camapp 3, where the body has it, the same
//                  three files for a short press and a long one. HDR1 stops by name. On the bodies whose application
//                  does not take the setting (E130, E133, E140, E142; E129, E132, E145) it stops by name with no file,
//                  and on the first four HDR at the dial's AP, HDR1, stops by its name. Control: the mutant no-aebkt
//                  takes the frames at one exposure
//   node emu/test/test_hdrbkt_old.mjs [--units]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';

// one body of each form: E144 (MODE_AUTOBKT), E148 (none, the drive an electronic one), E118 (the oldest GUI) and
// E130 (the application does not take the setting)
export const HDR_OLD_BODIES = ['E144', 'E148', 'E118', 'E130'];
// HDR's place among the titles of the dial's AP, and AP's among the dial's positions
const AP = { E130: 2, E133: 7, E140: 2, E142: 8 }, AP_HDR = 3;
// the bodies that take pictures under control camapp 3 as well (S-TAKEPIC's own series)
const TAKEPIC = ['E125', 'E134', 'E137', 'E139', 'E144', 'E148'];
const UNTAKEN = ['E130', 'E133', 'E140', 'E142', 'E129', 'E132', 'E145'];
const J = JSON.stringify, MODE_RECVIEW = 19, MODE_AUTOBKT = 5, SHOOTING = /^SS_COMMON\//;
const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
// MODE_BRACKET_HDR's values: the frames' EV of more exposure than the first
const SERIES = { 25: [0, -2, 2], 26: [0, -4, -2, 2, 4], 27: [0, -6, -4, -2, 2, 4, 6], 28: [0, -3, 3] }, HDR1 = 30;
const CALLBACKS = 'START_SHOOTING_PICTURE,START_EXPOSE,START_THROUGH_IMAGE_PROCESS,END_EXPOSE,END_SHOOTING_PICTURE';

export async function hdrOldUnits() {
  const { checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u;
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const { HDR_BRACKET } = await import('../src/lab/drive.mjs');
  const HDR = { id: 40, frames: new Map([[25, { count: 3, step: 512, hdr: true }]]), merges: new Map([[30, 'HDR1']]) };
  const at = (v, auto = 5) => {
    const c = Object.create(CamApp.prototype), all = { 7: 1, 43: 100, 30: 0, 31: 0, 5: 0, 40: 0, ...v }, t = { now: 0 };
    Object.assign(c, { wrote: [], all, t, log: [], shots: [], series: null, aebkt: null, aebkt_frames: 0, delivered: 0, shutter_sound: null,
      drive_ids: { drive: 7, records: new Map([[1, { take: 1, cont: 2, silent: 0 }], [0, { take: 0 }]]), speed: { low: [41, 42], high: [43, 44] }, limit: { low: [null, null], high: [null, null] },
        bracket: { ae: 30, menu: auto && 31, auto, frames: new Map([[4, { count: 3, step: 85 }]]), hdr: HDR }, others: [[HDR_BRACKET, 40, null]] },
      s: { opts: {}, pressed: new Set(['s1', 's2']), scene: null, mec: null, storage: null, lab: { lab_time: () => t.now, get: (id) => (id === MODE_RECVIEW ? 0 : all[id]), call: (_f, r) => { c.wrote.push([r.d0, r.a1]); } } },
      post_all() {}, expose() {}, expose_release() {}, defers_to_end: () => false, record_picture() { c.shots.push(Math.round(t.now / 1e6)); } });
    return c;
  };
  const tried = (f) => { try { return f() ?? null; } catch (e) { return e.message; } };
  const a = at({ 40: 25, 5: 25 });
  a.aebkt_sync();
  const first = J(a.wrote), ends = [0, 1, 2].map(() => [a.aebkt_next(), a.aebkt.at]);
  ok(first === J([[33425, 0]]) && J(ends) === J([[false, 1], [false, 2], [true, 0]]) && a.aebkt.lent === false, `the application's own HDR bracketing: its place alone is written: ${first}, ${J(ends)}`);
  ok(tried(() => a.release_refused()) === null && J(a.release_series()) === J({ ms: 100, left: null, whole: true }), `not refused, a whole series: ${J(a.release_series())}`);
  a.all[40] = 0; a.all[5] = 0; a.wrote.length = 0; a.aebkt_sync();
  ok(a.aebkt === null && J(a.wrote) === J([[33425, 0]]) && a.release_series().whole === false, `off: the place back at 0, MODE_AUTOBKT left: ${J(a.wrote)}`);
  const b = at({ 40: 25 }, null);
  b.aebkt_sync(); b.aebkt_next();
  ok(J(b.wrote) === J([[37489, 0], [37489, 1]]), `without MODE_AUTOBKT its own place: ${J(b.wrote)}`);
  const no = [at({ 40: 25 }), at({ 40: 30, 5: 30 }), at({ 40: 30 }, null)].map((c) => { c.aebkt_sync(); return tried(() => c.release_refused()); });
  ok(/^S-RELSEQ: an HDR bracket \(MODE_BRACKET_HDR, setting 40, at 25\) is not modelled$/.test(no[0]) && no.slice(1).every((e) => /^S-RELSEQ: HDR1 \(MODE_BRACKET_HDR, setting 40, at 30\) is not modelled$/.test(e)), `refused: ${J(no)}`);
  const single = at({ 40: 25, 5: 25, 7: 0 });
  single.aebkt_sync();
  ok(/an HDR bracketing with the drive \(setting 7\) at 0, no sequential/.test(tried(() => single.release_series())), `with a single drive refused: ${tried(() => single.release_series())}`);
  // S2 up after 20 ms, S1 too, and S1 down again: the three frames all the same
  const c = at({ 40: 25, 5: 25 });
  c.aebkt_sync();
  c.series_start(c.release_series());
  for (let ms = 10; ms <= 600; ms += 10) {
    c.t.now = ms * 1e6;
    if (ms === 20) { c.s.pressed.clear(); c.series.up = c.t.now; }
    c.series_run();
  }
  ok(c.shots.length === 3 && c.series === null, `a short press takes all three: ${c.shots} ms`);
  return u;
}

export async function hdrOldSession() {
  const { openRelease, checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const open = async (mutant, o = {}) => {
    const x = await openRelease(mutant, o);
    for (const k of START_PROMPT[MODEL] ?? []) x.press(k);
    x.ids = driveIds(x.s.lab.image);
    x.s.set(MODE_RECVIEW, 0);
    x.edge = (k, a, ms) => { x.pl.run_input({ type: 'key', id: k, action: a }); x.idle(ms); };
    x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
    x.idle(300);
    return x;
  };
  // the setting to its value v by its descriptor's own record; its rules read more values than set's budget allows
  const hdr = (x, v) => {
    const S = x.s.constructor, budget = S.SET_HOOKS, { lab } = x.s, sim = lab.sim, { id } = x.ids.bracket.hdr, d = lab.descriptor(id).address;
    const size = sim.u32(d + 12) >>> 16, n = (sim.u32(d + 12) & 0xffff) / size, k = Array.from({ length: n }, (_, i) => sim.u32(sim.u32(d + 8) + 4 * i)).indexOf(v);
    S.SET_HOOKS = 200000;
    try { x.s.set_group(id, Array.from({ length: size / 4 }, (_, i) => sim.u32(sim.u32(d + 4) + size * k + 4 * i) >>> 0)); } finally { S.SET_HOOKS = budget; }
    x.cam.pump(); x.idle(300);
  };
  const taken = (x, n) => x.cam.images.slice(n).map((im) => {
    const v = openVolume((lba, c) => x.s.storage.card.read(lba, c)), e = readExif(v.data(v.find(im.file.path.split('\\').slice(1).join('/')))).exif, q = (t) => { const [a, b] = e.get(t); return a / b; };
    const c = x.cam.views.get(im.release)?.capture;
    return { number: im.number, exif: q(0x829A) * e.get(0x8827) / q(0x829D) ** 2, cap: c.shutter_s * c.iso / c.aperture ** 2, show: `${im.number}: ${q(0x829A).toPrecision(3)} s F${q(0x829D)} ISO ${e.get(0x8827)}` };
  });
  const press = (x, ms, after = 1200) => {
    const n = x.cam.images.length;
    x.edge('s1', 'down', 200); x.posts.length = 0;
    x.edge('s2', 'down', ms); x.edge('s2', 'up', 60); x.edge('s1', 'up', after);
    return taken(x, n);
  };
  const seen = (x) => x.posts.map(([, n]) => n).join();
  const ev = (l, k, from) => l.map((f) => Math.log2(f[k] / from[k])), text = (l) => l.map((f) => f.show).join(', ');
  if (UNTAKEN.includes(MODEL)) {
    const x = await open(undefined);
    let e = null, auto = null;
    try { hdr(x, 25); auto = x.s.lab.get(MODE_AUTOBKT); press(x, 40); } catch (err) { e = err.message; }
    ok(auto === 0 && /^S-RELSEQ: an HDR bracket \(MODE_BRACKET_HDR, setting \d+, at 25\) is not modelled$/.test(e ?? '') && x.cam.images.length === 0, `${MODEL}: the application leaves MODE_AUTOBKT at ${auto}, and S2 stops by name: ${String(e).slice(0, 300)}, ${x.cam.images.length} file(s)`);
    x.close();
    if (AP[MODEL] !== undefined) {
      const y = await open(undefined);
      let stop = null, group = null;
      try {
        y.pl.run_input({ type: 'switch', id: 'mode_dial', value: AP[MODEL] }); y.idle(1500);
        y.press('ok', 800);
        for (let i = 0; i < AP_HDR; i++) y.press('right', 500);
        y.press('ok', 900);
        group = [y.s.lab.get(MODE_AUTOBKT), y.s.lab.get(y.ids.bracket.hdr.id)];
        press(y, 40);
      } catch (err) { stop = err.message; }
      ok(J(group) === J([HDR1, 0]) && /^S-RELSEQ: HDR1 \(MODE_AUTOBKT, setting 5, at 30\) is not modelled$/.test(stop ?? '') && y.cam.images.length === 0, `${MODEL}: HDR at the dial's AP: MODE_AUTOBKT and MODE_BRACKET_HDR ${group}, ${String(stop).slice(0, 300)}, ${y.cam.images.length} file(s)`);
      y.close();
    }
    return u;
  }
  {
    const x = await open(undefined);
    try {
      const drive = x.s.lab.get(x.ids.drive), one = press(x, 40);
      ok(one.length === 1, `${MODEL}: a single picture first: ${text(one)}`);
      for (const [v, want] of Object.entries(SERIES)) {
        hdr(x, Number(v));
        const auto = x.ids.bracket.auto === null ? null : x.s.lab.get(MODE_AUTOBKT), rec = x.ids.records.get(x.s.lab.get(x.ids.drive));
        ok((auto === null || auto === Number(v)) && rec.take === 1, `${MODEL}, HDR ${v}: the application's MODE_AUTOBKT ${auto} and drive ${x.s.lab.get(x.ids.drive)}`);
        const l = press(x, v === '28' ? 1500 : 40), cap = ev(l, 'cap', one[0]), exif = ev(l, 'exif', one[0]);
        ok(l.length === want.length && want.every((w, k) => Math.abs(cap[k] - w) < 0.05 && Math.abs(exif[k] - w) < 0.5) && l.every((f, k) => f.number === l[0].number + k),
          `${MODEL}, HDR ${v}: ${l.length} files, ${cap.map((e) => e.toFixed(2))} EV, by the Exif ${exif.map((e) => e.toFixed(2))} (want ${want}): ${text(l)}`);
        ok(seen(x) === CALLBACKS && SHOOTING.test(x.state()), `${MODEL}, HDR ${v}: one release: ${seen(x)}; ${x.state()}`);
      }
      ok(x.pl.stand_ins_in_use().includes('S-AEBKT'), `${MODEL}: S-AEBKT listed`);
      hdr(x, 0);
      const last = press(x, 40);
      ok(last.length === 1 && Math.abs(ev(last, 'cap', one[0])[0]) < 0.05 && x.s.lab.get(x.ids.drive) === drive, `${MODEL}: HDR off, the drive at ${x.s.lab.get(x.ids.drive)} (${drive} before): ${text(last)}, ${ev(last, 'cap', one[0])} EV from ${text(one)}`);
      x.press('play', 1500);
      ok(/^SS_PLAY_/.test(x.state()), `${MODEL}: PLAY after it: ${x.state()}`);
    } catch (e) { ok(false, `${MODEL}: ${String(e.stack).slice(0, 700)}`); }
    x.close();
  }
  if (TAKEPIC.includes(MODEL)) {
    const x = await open(undefined, { camapp: '3' });
    try {
      const one = press(x, 60, 1800);
      hdr(x, 25);
      for (const ms of [60, 1500]) {
        const l = press(x, ms, 1800), cap = ev(l, 'cap', one[0]);
        ok(one.length === 1 && l.length === 3 && SERIES[25].every((w, k) => Math.abs(cap[k] - w) < 0.05) && SHOOTING.test(x.state()), `${MODEL}, control camapp 3, HDR 25, S2 for ${ms} ms: ${cap.map((c) => c.toFixed(2))} EV: ${text(l)}; ${x.state()}`);
      }
      hdr(x, 0);
      const last = press(x, 60, 1800);
      ok(last.length === 1 && Math.abs(ev(last, 'cap', one[0])[0]) < 0.05, `${MODEL}, control camapp 3, HDR off: ${text(last)}, ${ev(last, 'cap', one[0])} EV from ${text(one)}`);
    } catch (e) { ok(false, `${MODEL}, control camapp 3: ${String(e.stack).slice(0, 700)}`); }
    x.close();
  }
  {
    const x = await open(undefined);
    let e = null;
    try { hdr(x, HDR1); press(x, 40); } catch (err) { e = err.message; }
    ok(/^S-RELSEQ: HDR1 \(MODE_BRACKET_HDR, setting \d+, at 30\) is not modelled$/.test(e ?? '') && x.cam.images.length === 0, `${MODEL}: HDR1 stops by name: ${String(e).slice(0, 300)}, ${x.cam.images.length} file(s)`);
    x.close();
  }
  {
    const x = await open('no-aebkt');
    try {
      hdr(x, 25);
      const l = press(x, 400);
      ok(l.length > 1 && l.every((f) => f.cap === l[0].cap), `${MODEL}, the mutant no-aebkt: the frames at one exposure: ${text(l)}`);
    } catch (e) { ok(false, `${MODEL}, the mutant no-aebkt: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [name, fn] of process.argv.includes('--units') ? [['units', hdrOldUnits]] : [['units', hdrOldUnits], [process.env.OM_EMU_MODEL, hdrOldSession]]) {
    const r = await fn();
    console.log(`HDR bracketing under camapp 1, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
