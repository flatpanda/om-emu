// Several frames for one picture, or several files of one frame, on the bodies before the OM-1 (src/lab/camapp.mjs
// release_picture, merge_taken, multi_taken; src/lab/rec.mjs old_several; src/lab/multiexp.mjs sumPictures;
// src/fw/facts-bracket.mjs; docs/model-survey.md finding 219):
//   severalOldUnits    (firmware-free) the sum of pictures in linear light, with and without a gain; what a release makes
//                      of the settings, and what goes with none of the three; HDR1 in a self timer's drive refused; a
//                      multiple exposure left before its last frame, a file of what it has
//   severalOldSession  (firmware: OM_EMU_MODEL, E144 by default) under control camapp 1, and under 3 where the body takes
//                      pictures with it: HDR1 (on E130, E133, E140 and E142 by the dial's AP) four frames and one file a
//                      press, at -1.5, -0.5, 0.5 and 1.5 EV (the E118 family: -1, 0, 1 and 2), StackedImage 5 4, the
//                      exposure of a single picture, the plan a single picture's again after it; the frames held to the
//                      shutter's shortest time in bright light (E144, E148); a self timer's drive refused; HDR2 on E144; a multiple exposure of two one file at the second
//                      release, brighter than a single picture, and not with Auto Gain, MultipleExposureMode 2; left after
//                      its first frame by MENU, PLAY or the mode dial, one file of it; the ART
//                      bracket a file for each mode of TAKE's list, each with its ArtFilter; the settings off, a single
//                      picture again; PLAY. E129, E132 and E145, whose application takes neither HDR1 nor a multiple
//                      exposure, stop by name. Controls: the mutant series-single takes one picture of each; the
//                      rules refuse a changed image
//   node emu/test/test_several_old.mjs [--units]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';

// one body of each form: E144 and E148 (no MODE_AUTOBKT, HDR1 with a single drive), E118 (TAKE's own fills), E130 (the
// dial's AP), E145 (the ART bracket alone) and E120 (HDR1 stops by name under control camapp 3)
export const SEVERAL_OLD_BODIES = ['E144', 'E148', 'E118', 'E130', 'E145', 'E120'];
const AP = { E130: 2, E133: 7, E140: 2, E142: 8 }, AP_HDR = 3, AP_MULTI = 2, BARE = ['E129', 'E132', 'E145'], NO_TAKEPIC = ['E118', 'E120', 'E122'];
const START_PROMPT = { E145: ['menu'], E129: ['menu'], E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };
const J = JSON.stringify, MODE_RECVIEW = 19, SHOOTING = /^SS_COMMON\//, HDR1 = 30, HDR2 = 31;
const STEPS = (v, m) => (NO_TAKEPIC.includes(m) ? [-1, 0, 1, 2] : [-1.5, -0.5, 0.5, 1.5]).map((e, k) => (v === HDR1 ? e : NO_TAKEPIC.includes(m) ? 2 * e : [-2, -0.5, 0.5, 2][k])), STACKED = { [HDR1]: '5,4', [HDR2]: '6,4' };
const MAKER_NOTE = 0x927C, EXPOSURE_TIME = 0x829A, F_NUMBER = 0x829D, ISO = 0x8827;
// a maker note's values of a tag of type (3 SHORT, 4 LONG) and n values, found by its directory entry's first eight bytes
const note = (mn, tag, type, n) => {
  const head = [tag & 0xff, tag >> 8, type, 0, n, 0, 0, 0], size = type === 3 ? 2 : 4, at = mn.findIndex((_, k) => head.every((v, j) => mn[k + j] === v));
  if (at < 0) return null;
  const u = (o, l) => Array.from({ length: l }, (_, k) => mn[o + k] * 2 ** (8 * k)).reduce((a, b) => a + b, 0), from = size * n <= 4 ? at + 8 : u(at + 8, 4);
  return Array.from({ length: n }, (_, k) => u(from + size * k, size)).join();
};

export async function severalOldUnits() {
  const { checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u;
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const { sumPictures, GAIN_ONE } = await import('../src/lab/multiexp.mjs');
  const { light, shown } = await import('../src/lab/rawscene.mjs');
  const flat = (...l) => [4, 2, [0, 1].map(() => Uint8Array.from([0, 1].flatMap(() => l)))];
  const [w, h, rows] = sumPictures([flat(100, 128, 60, 128), flat(100, 128, 60, 128)], [GAIN_ONE, GAIN_ONE]), twice = (v) => Math.round(shown(2 * light(v)));
  ok(w === 4 && h === 2 && J([...rows[1]]) === J([twice(100), 128, twice(60), 128, twice(100), 128, twice(60), 128]), `two frames added in linear light: ${rows[1]}`);
  const half = sumPictures([flat(100, 110, 80, 140), flat(100, 110, 80, 140)], [GAIN_ONE / 2, GAIN_ONE / 2])[2][0];
  ok([...half.subarray(0, 4)].every((v, k) => Math.abs(v - [100, 110, 80, 140][k]) <= 1), `at half the gain each the picture itself: ${half}`);
  ok(J([...sumPictures([flat(240, 128, 240, 128), flat(240, 128, 240, 128)], [GAIN_ONE, GAIN_ONE])[2][0].subarray(0, 4)]) === '[255,128,255,128]', 'held to white');
  let e = null;
  try { sumPictures([flat(1, 1, 1, 1), [2, 2, []]], [1, 1]); } catch (x) { e = x.message; }
  ok(/^A-OLDSUM-1: pictures of 4 x 2, 2 x 2$/.test(e ?? ''), `pictures of two sizes: ${e}`);
  // the settings: 30 the AE bracket, 31 the switch, 40 HDR, 41 ART, 42 the frames of a multiple exposure, 43 its switch
  const hdr = { id: 40, frames: new Map(), merges: new Map([[HDR1, 'HDR1']]), merged: new Map([[HDR1, { count: 4, step: 0, hdr: true, merge: 'HDR1' }]]) };
  const at = (v, whole = true, mutant = undefined) => {
    const c = Object.create(CamApp.prototype), all = { 24: 211, 7: 0, 30: 0, 31: 0, 5: 0, 40: 0, 41: 0, 42: 0, 43: 0, 44: 0, ...v }, did = [];
    Object.assign(c, { did, all, log: [], aebkt: null, aebkt_frames: 0, takepic_held: null, multi_open: [], multi_n: 0, merge_from: [], release: 0, views: new Map(),
      drive_ids: { drive: 7, records: new Map([[0, { take: 0, drive: 0 }], [4, { take: 0, drive: 1 }]]), highres: null, multi_on: 43, multi_auto: 45, bracket: { ae: 30, menu: 31, auto: 5, frames: new Map(), hdr },
        others: [['MODE_BRACKET_WB', 44, null], ['MODE_BRACKET_PICT_ONOFF', 41, null], ['MODE_BRACKET_HDR', 40, null], ['MODE_MULTI_EXPOSURE_FRAME', 42, null]] },
      s: { opts: { mutant }, storage: { rec: { whole, image: {} } }, lab: { get: (id) => all[id], state: () => 0x108 } },
      shot_tv: () => 0, shot_property: (id) => ({ 6209: all[42], 10401: all[43] })[id] ?? 0, series: null, timer: null, timed: [], shooting: true, aebkt_write() {}, multi_add(f) { did.push(`sum of ${f.map((x) => x.release)}`); }, merge_view() {}, merge_record(f) { did.push(`merge of ${f.map((x) => x.release)}`); },
      record_picture() { did.push('still'); }, record_several(what) { did.push(what.what); } });
    c.shoot = (n) => { for (let k = 0; k < n; k++) { c.release += 1; c.release_picture(); } return did.splice(0).join(); };
    return c;
  };
  const tried = (f) => { try { return f() ?? null; } catch (x) { return x.message; } };
  ok(at({}).shoot(2) === 'still,still' && at({ 41: 1, 31: 1 }).shoot(1) === 'art' && at({ 41: 1 }).shoot(1) === 'still', 'a still; the ART bracket with the bracket menu\'s switch, and without it');
  const m = at({ 42: 2, 43: 1 });
  ok(m.shoot(1) === '' && m.shoot(1) === 'sum of 1,2,multi' && m.shoot(1) === '' && (m.all[42] = 0, m.shoot(1)) === 'multi,still' && (m.all[42] = 2, m.shoot(2)) === 'sum of 5,6,multi', 'a multiple exposure: nothing, then the sum; switched off in the middle a file of the first frame, and it starts again');
  const left = (f, v = { 42: 2, 43: 1 }) => { const c = at(v); c.shoot(1); f(c); return c.did.splice(0).join() + ` ${c.multi_open.length} ` + c.shoot(1); };
  ok(left((c) => c.multi_key('menu', 'down')) === 'multi 0 ' && left((c) => c.multi_key('play', 'down')) === 'multi 0 ' && left((c) => { c.all[42] = 0; c.multi_tick(); c.all[42] = 2; }) === 'multi 0 '
    && left((c) => { c.shooting = false; c.multi_tick(); }) === 'multi 0 ', 'left after the first frame by MENU, PLAY, the setting or the service\'s end: a file of it, and the next press is a first frame again');
  ok(left((c) => { c.multi_key('ok', 'down'); c.multi_key('menu', 'up'); c.multi_tick(); }) === ' 1 sum of 1,2,multi' && left((c) => { c.timed.push([0, 'END_EXPOSE', 0]); c.multi_key('menu', 'down'); }) === ' 1 sum of 1,2,multi'
    && left((c) => { c.timed.push([0, 'END_RECVIEW', 0]); c.multi_key('menu', 'down'); }) === 'multi 0 ', 'another key and an exposure under way leave it; the rec view does not');
  ok(at({ 42: 2 }).multi_set() === 0 && /a multiple exposure .* is not modelled$/.test(tried(() => at({ 42: 2 }).release_refused())) && tried(() => at({ 42: 2, 43: 1 }).release_refused()) === null, 'the frames set, and the application has it off: refused');
  const g = at({ 40: HDR1, 5: HDR1 }), ap = at({ 5: HDR1 });
  g.aebkt_sync(); ap.aebkt_sync();
  const opened = [!!g.aebkt.open, (g.merge_open(), g.aebkt.open)];
  ok(g.shoot(3) === '' && g.shoot(1) === 'merge of 1,2,3,4' && ap.shoot(4) === 'merge of 1,2,3,4' && J(g.release_series()) === J({ ms: 0, left: null, whole: true }), 'HDR1: one merge of four, by the dial\'s AP as well; with a single drive the frames follow at once');
  ok(at({ 40: HDR1, 5: HDR1 }, false).hdr_set() === null && at({ 41: 1, 31: 1 }, true, 'series-single').shoot(1) === 'still', 'none where REC_IMAGE does not take the packet, and none with the mutant');
  ok(J([...opened, g.aebkt.open, g.aebkt.at]) === '[false,true,false,0]' && (g.merge_open(), g.shoot(2), g.merge_close(), J([g.aebkt.open, g.aebkt.at])) === '[false,0]', 'the steps from the press to the last frame alone, and none after a series that ends before it');
  const self = at({ 40: HDR1, 5: HDR1, 7: 4 });
  self.aebkt_sync();
  ok(/^S-RELSEQ: HDR1 with the drive \(setting 7\) at 4, no sequential, is not modelled$/.test(tried(() => self.release_series())) && at({ 7: 4 }).release_series() === null, `HDR1 in a self timer's drive: ${tried(() => self.release_series())}`);
  const other = (v, series = null, bulb = null) => { const c = at(v); c.aebkt_sync(); return c.several_with(series, bulb); };
  ok(other({ 42: 2, 43: 1 }) === null && other({ 40: HDR1, 5: HDR1 }, {}) === null && other({ 44: 1 }) === null && other({ 42: 2, 43: 1, 41: 1, 31: 1 }) === 'a multiple exposure with an ART bracket' && other({ 42: 2, 43: 1 }, {}) === 'a multiple exposure with a sequential drive'
    && other({ 40: HDR1, 5: HDR1, 44: 1 }) === 'HDR1 with MODE_BRACKET_WB' && other({ 41: 1, 31: 1 }, null, { what: 'a BULB shot' }) === 'an ART bracket with a BULB shot', 'what goes with none of the three, by its name');
  return u;
}

export async function severalOldSession() {
  const { openRelease, checker } = await import('./test_relseq.mjs');
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { driveIds } = await import('../src/lab/drive.mjs');
  const { severalFields, mergeBracket, mergedExposure } = await import('../src/fw/facts-bracket.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  // (rules of these settings read more values than set's budget allows)
  const big = (x, f) => { const S = x.s.constructor, budget = S.SET_HOOKS; S.SET_HOOKS = 1000000; try { f(); } finally { S.SET_HOOKS = budget; } x.cam.pump(); x.idle(400); };
  const group = (x, id, v) => big(x, () => {
    const { lab } = x.s, w = (a) => lab.sim.u32(a >>> 0) >>> 0, d = lab.descriptor(id).address, size = w(d + 12) >>> 16, k = Array.from({ length: (w(d + 12) & 0xffff) / size }, (_, i) => w(w(d + 8) + 4 * i)).indexOf(v);
    x.s.set_group(id, Array.from({ length: size / 4 }, (_, i) => w(w(d + 4) + size * k + 4 * i)));
  });
  const set = (x, name, v) => big(x, () => x.s.set(typeof name === 'number' ? name : x.ids.others.find(([n]) => n === name)[1], v));
  // (the application takes such a setting over as it comes back to the shooting screen: X, camapp 3)
  const menu = (x) => { for (let k = 0; k < 2; k++) x.press('menu', 800); };
  const session = async (what, camapp, mutant, f) => {
    const tag = `${MODEL}, control camapp ${camapp}${mutant ? `, the mutant ${mutant}` : ''}, ${what}`;
    let x = null;
    try {
      x = await openRelease(mutant, { camapp });
      for (const k of START_PROMPT[MODEL] ?? []) x.press(k);
      // (the player plans the exposure again after each input: player.mjs _apply)
      for (const [o, k] of [[x.pl, 'run_input'], [x, 'press']]) { const own = o[k].bind(o); o[k] = (...a) => { const r = own(...a); x.cam.expose(); return r; }; }
      x.ids = driveIds(x.s.lab.image);
      x.s.set(MODE_RECVIEW, 0);
      x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } });
      x.idle(400);
      // one short press; its files
      x.shot = () => {
        const n = x.cam.images.length;
        for (const [k, a, ms] of [['s1', 'down', 300], ['s2', 'down', 60], ['s2', 'up', 100], ['s1', 'up', 2500]]) { x.pl.run_input({ type: 'key', id: k, action: a }); x.idle(ms); }
        return x.cam.images.slice(n).map((im) => x.exif(im));
      };
      x.exif = (im) => {
          const v = openVolume((lba, c) => x.s.storage.card.read(lba, c)), b = v.data(v.find(im.file.path.split('\\').slice(1).join('/'))), e = readExif(b).exif, q = (t) => { const [a, c] = e.get(t); return a / c; };
          const y = decodeJpeg(b).components[0].samples, mn = e.get(MAKER_NOTE);
          return { number: im.number, view: x.cam.views.get(im.release), exif: [q(EXPOSURE_TIME), q(F_NUMBER), e.get(ISO)].join(), luma: y.reduce((a, c) => a + c, 0) / y.length,
            stacked: note(mn, 0x0804, 4, 2), multi: note(mn, 0x101C, 3, 2), art: Number(note(mn, 0x0529, 3, 4)?.split(',')[0]) };
      };
      // the dial at AP, and its title n
      x.ap = (n) => { x.pl.run_input({ type: 'switch', id: 'mode_dial', value: AP[MODEL] }); x.idle(1500); x.press('ok', 800); for (let i = 0; i < n; i++) x.press('right', 500); x.press('ok', 900); };
      f(x, tag);
    } catch (e) { ok(false, `${tag}: ${String(e.stack).slice(0, 700)}`); }
    x?.close();
  };
  const light = (c) => c.shutter_s * c.iso / c.aperture ** 2, show = (l) => J(l.map(({ view, ...f }) => ({ ...f, luma: +f.luma.toFixed(1) })));
  const plain = (x, tag, one) => { const l = x.shot(); ok(l.length === 1 && l[0].stacked === '0,0' && l[0].multi === '0,1' && l[0].art === 0 && l[0].exif === one.exif, `${tag}: switched off a single picture: ${show(l)}`); };
  const hdr = (v, camapp) => session(`HDR${v - HDR1 + 1}`, camapp, undefined, (x, tag) => {
    const [one] = x.shot(), dial = AP[MODEL] !== undefined;
    if (dial) x.ap(AP_HDR); else group(x, x.ids.bracket.hdr.id, v);
    if (MODEL === 'E120' && camapp === '3') {
      let why = null;
      try { x.shot(); } catch (e) { why = e.message; }
      return ok(/S-TAKEPIC: .*the HDR merge, whose progress .* is not modelled under control camapp 3/.test(why ?? '') && x.cam.images.length === 1, `${tag}: stops by name: ${why}`);
    }
    x.cam.expose();
    const plan = () => J([x.cam.plan.tv, x.cam.plan.av, x.cam.plan.sv, x.cam.shot_tv()]), before = plan();
    for (let k = 0; k < 2; k++) {
      const l = x.shot(), ev = l[0]?.view?.merge?.map((f) => Math.log2(light(f.capture) / light(one.view.capture))) ?? [];
      ok(l.length === 1 && l[0].stacked === STACKED[v] && l[0].exif === one.exif && l[0].number === one.number + 1 + k, `${tag}: a press, one file at the single picture's exposure ${one.exif}: ${show(l)}`);
      ok(ev.length === 4 && ev.every((e, i) => Math.abs(e - STEPS(v, MODEL)[i]) < 0.02) && SHOOTING.test(x.state()), `${tag}: the frames at ${ev.map((e) => e.toFixed(2))} EV; ${x.state()}`);
    }
    const after = plan();
    x.edge('s1', 'down', 400); x.cam.expose();
    const half = plan();
    x.edge('s1', 'up', 400);
    ok(after === before && half === before, `${tag}: the plan a single picture's before the press, after it and with S1 down: ${before} ${after} ${half}`);
    ok(x.pl.stand_ins_in_use().includes('A-HDRMERGE-1') && !x.pl.stand_ins_in_use().includes('A-OLDSUM-1'), `${tag}: A-HDRMERGE-1 listed`);
    if (!dial) { group(x, x.ids.bracket.hdr.id, 0); plain(x, tag, one); }
    x.press('play', 1500);
    ok(/^SS_PLAY_/.test(x.state()), `${tag}: PLAY after it: ${x.state()}`);
  });
  const multi = (camapp) => session('a multiple exposure', camapp, undefined, (x, tag) => {
    const [one] = x.shot(), dial = AP[MODEL] !== undefined, gain = (v) => { if (x.s.lab.get(x.ids.multi_auto) !== v) set(x, x.ids.multi_auto, v); };
    if (dial) x.ap(AP_MULTI); else { set(x, 'MODE_MULTI_EXPOSURE_FRAME', 2); menu(x); }
    gain(0);
    for (const auto of [0, 1]) {
      gain(auto);
      const a = x.shot(), b = x.shot(), more = b[0]?.luma - one.luma;
      x.idle(3000);                                            // (camapp 3: the application's own rec view of the file
                                                               // lasts 3 s, in which E137 takes no S1, X)
      ok(a.length === 0 && b.length === 1 && b[0].multi === '2,1' && b[0].stacked === '0,0' && b[0].exif === one.exif, `${tag}, Auto Gain ${auto}: no file, then one: ${show(a)} ${show(b)}`);
      ok((auto ? Math.abs(more) < 3 : more > 15) && SHOOTING.test(x.state()), `${tag}, Auto Gain ${auto}: brighter than a single picture by ${more?.toFixed(1)}; ${x.state()}`);
    }
    ok(x.pl.stand_ins_in_use().includes('A-OLDSUM-1') && !x.pl.stand_ins_in_use().includes('A-HDRMERGE-1'), `${tag}: A-OLDSUM-1 listed`);
    if (!dial) { set(x, 'MODE_MULTI_EXPOSURE_FRAME', 0); plain(x, tag, one); }
  });
  // the scene at EV 19: the plan at the shortest time, the frames no shorter (the firmware's own limit)
  const bright = () => session('HDR1 at EV 19', '1', undefined, (x, tag) => {
    x.pl.run_input({ type: 'scene', change: { ev: 19 } });
    group(x, x.ids.bracket.hdr.id, HDR1);
    const taken = [], own = x.cam.merge_record;
    x.cam.merge_record = function (frames) { taken.push(...frames.map((f) => f.tv)); return own.call(this, frames); };
    const [f] = x.shot(), { tv } = x.cam.plan;
    ok(f && tv === 3328 && J(taken) === '[3328,3328,3200,2944]', `${tag}: the plan's Tv ${tv}, the frames' ${taken}`);
  });
  const self = () => session('HDR1 with the 2 s self timer', '1', undefined, (x, tag) => {
    let e = null;
    group(x, x.ids.bracket.hdr.id, HDR1); group(x, x.ids.drive, 4);
    try { x.shot(); } catch (err) { e = err.message; }
    ok(/^S-RELSEQ: HDR1 with the drive .* no sequential, is not modelled/.test(e ?? '') && x.cam.images.length === 0, `${tag}: stops by name: ${e}`);
  });
  // a multiple exposure left after its first frame: by the application under control camapp 3, by S-RELSEQ under 1
  const left = (camapp) => session('a multiple exposure left after one frame', camapp, undefined, (x, tag) => {
    const [one] = x.shot(), files = () => x.cam.images.length;
    for (const [what, leave] of [['MENU', () => { x.press('menu', 1500); if (!SHOOTING.test(x.state())) x.press('menu', 1500); }], ['PLAY', () => { for (let k = 0; k < 3 && !/^SS_PLAY_/.test(x.state()); k++) x.press('play', 2000); }],
      ['the mode dial', () => { x.pl.run_input({ type: 'switch', id: 'mode_dial', value: 2 }); x.idle(1500); }]]) {
      if (x.s.lab.get(x.ids.multi_on) !== 1) set(x, 'MODE_MULTI_EXPOSURE_FRAME', 2);
      menu(x);
      const n = files(), a = x.shot(), at = files();
      leave();
      const state = x.state(), im = x.cam.images.at(-1), { view, ...e } = im ? x.exif(im) : {};
      ok(a.length === 0 && at === n && files() === n + 1 && e.exif === one.exif && e.multi === '2,1' && x.cam.multi_open.length === 0, `${tag}, ${what}: no file, then one of the frame: ${files() - n}, ${J(e)}${view ? '' : ', no view'}; ${state}`);
      if (what === 'the mode dial') return;
      if (/^SS_PLAY_/.test(state)) { ok(camapp !== '1' || !/NO_PICTURE/.test(state), `${tag}, ${what}: the picture shown: ${state}`); x.press('play', 1500); }
      x.idle(3000);
      if (x.s.lab.get(x.ids.multi_on) !== 1) { set(x, 'MODE_MULTI_EXPOSURE_FRAME', 2); menu(x); }
      const b = x.shot().length, c = x.shot().length;
      x.idle(3000);
      ok(b === 0 && c === 1, `${tag}, ${what}: the next two presses a new one: ${b}, ${c} file(s)`);
    }
  });
  const artOn = (x) => { if (x.ids.bracket.menu !== null) set(x, x.ids.bracket.menu, 1); group(x, x.ids.bracket.ae, 0); set(x, 'MODE_BRACKET_PICT_ONOFF', 1); menu(x); };
  const art = (camapp) => session('the ART bracket', camapp, undefined, (x, tag) => {
    const [one] = x.shot();
    artOn(x);
    const l = x.shot(), modes = x.s.storage.rec.art_modes_last ?? [], filters = l.slice(1).map((f) => f.art);
    ok(modes.length > 10 && l.length === modes.length && l.every((f, k) => f.number === one.number + 1 + k && f.exif === one.exif), `${tag}: a file for each of the modes ${modes}: ${show(l)}`);
    ok(l[0]?.art === 0 && filters.every((v) => v > 0) && new Set(filters).size === filters.length, `${tag}: the first without a filter, each other its own ArtFilter: ${filters}`);
    set(x, 'MODE_BRACKET_PICT_ONOFF', 0);
    plain(x, tag, one);
  });
  // the rules on this body's image, and a changed one refused: TAKE's fill of the kind away, and there twice
  await session('the rules', '1', undefined, (x, tag) => {
    const { image } = x.s.lab, F = severalFields(image), at = image.findIndex((v, o) => v === 0x80 && image[o + 1] === 11 && image[o + 2] === 0xfa && (image[o + 4] | image[o + 5] << 8) === F.kind);
    const refused = (change) => { const b = image.slice(); change(b); try { severalFields(b); return 'none'; } catch (e) { return e.message; } };
    const none = refused((b) => { b[at + 1] = 12; }), two = refused((b) => { b.copyWithin(0x1000, at - 40, at + 8); });
    ok(at > 0 && /^severalFields: 0 fills of the kind byte/.test(none) && /^severalFields: 2 fills of the kind byte/.test(two), `${tag}: ${J(F)}; changed: ${none}; ${two}`);
    const B = mergeBracket(image), word = (v) => [0, 8, 16, 24].map((k) => v >>> k & 0xff);
    ok((mergedExposure(image) === null) === NO_TAKEPIC.includes(MODEL) && (B.flag === null) === NO_TAKEPIC.includes(MODEL), `${tag}: the merged exposure's fields ${J(mergedExposure(image))}, the bracket's bytes ${J(B)}`);
    const q = image.findIndex((v, o) => v === 0xa0 && image[o + 1] === 1 && image[o + 2] === 0xc9 && word(B.flag ?? B.mode_ref).every((c, k) => image[o + (B.flag === null ? 8 : 6) + k] === c)), gone = image.slice();
    let e = null;
    gone[q + 1] = 2;
    try { mergeBracket(gone); } catch (err) { e = err.message; }
    ok(q > 0 && /^mergeBracket: 0 tests of the bracket/.test(e ?? ''), `${tag}: changed: ${e}`);
  });
  for (const camapp of ['1', '3']) {
    if (!BARE.includes(MODEL)) { await hdr(HDR1, camapp); await multi(camapp); }
    if (MODEL === 'E144' && camapp === '1') await hdr(HDR2, camapp);
    if (!BARE.includes(MODEL) && AP[MODEL] === undefined) await left(camapp);
    await art(camapp);
  }
  if (['E144', 'E148'].includes(MODEL)) { await bright(); await self(); }
  if (BARE.includes(MODEL)) for (const [what, on] of [['HDR1', (x) => group(x, x.ids.bracket.hdr.id, HDR1)], ['a multiple exposure', (x) => set(x, 'MODE_MULTI_EXPOSURE_FRAME', 2)]]) {
    await session(`${what}, which the application does not take`, '1', undefined, (x, tag) => {
      let e = null;
      on(x);
      try { x.shot(); } catch (err) { e = err.message; }
      ok((e ?? '').startsWith(`S-RELSEQ: ${what} (`) && x.cam.images.length === 0, `${tag}: stops by name: ${String(e).slice(0, 300)}, ${x.cam.images.length} file(s)`);
    });
  }
  await session('the ART bracket', '1', 'series-single', (x, tag) => { artOn(x); const l = x.shot(); ok(l.length === 1, `${tag}: one picture: ${show(l)}`); });
  if (!BARE.includes(MODEL) && AP[MODEL] === undefined) await session('a multiple exposure', '1', 'series-single', (x, tag) => { set(x, 'MODE_MULTI_EXPOSURE_FRAME', 2); const l = x.shot(); ok(l.length === 1, `${tag}: one picture: ${show(l)}`); });
  return u;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [name, fn] of process.argv.includes('--units') ? [['units', severalOldUnits]] : [['units', severalOldUnits], [process.env.OM_EMU_MODEL, severalOldSession]]) {
    const r = await fn();
    console.log(`HDR1, a multiple exposure and the ART bracket before the OM-1, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
