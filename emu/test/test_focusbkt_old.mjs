// Focus BKT under control camapp 1 on the bodies before the OM-1 with the lens on the mount native, E144 and E148
// (src/lab/focusbkt.mjs, S-RELSEQ's series in src/lab/camapp.mjs, src/fw/facts-focus.mjs; docs/model-survey.md
// finding 207):
//   focusOldUnits    (firmware-free) the rule over made-up code, and when S-RELSEQ takes the series
//   focusOldSession  (firmware: OM_EMU_MODEL, E144 by default) with Focus BKT on and four shots, one short press of S2
//                    writes four files, one after the other, each focused one step farther than the one before, and
//                    the lens goes back; a second one the same; at the far end of the lens's range the series ends
//                    early; a charge time stops by name, and so does control camapp 3; off, a single picture; PLAY.
//                    Control: a lens that takes the drive and does not move stops the series at its second picture. On
//                    a body with S-LENS (E125) the release stops by name with no file
//   node emu/test/test_focusbkt_old.mjs [--units]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';

export const FOCUS_OLD_BODIES = ['E144', 'E148', 'E125'];
const J = JSON.stringify, SHOTS = 4, MODE_RECVIEW = 19, STEP = 40;
const BRACKET_MENU = 37873, ONOFF = 36241, SHOTS_AT = 36274, CHARGE = 62274;       // the settings' properties

function checker() {
  const u = { checks: 0, bad: [], ok: (cond, what) => { u.checks++; if (!cond) u.bad.push(what); } };
  return u;
}

export async function focusOldUnits() {
  const u = checker(), { ok } = u;
  const { focusSeries } = await import('../src/fw/facts-focus.mjs');
  const { CamApp } = await import('../src/lab/camapp.mjs');
  const tried = (f) => { try { return f() ?? null; } catch (e) { return e.message; } };
  const le = (v) => [v, v >>> 8, v >>> 16, v >>> 24].map((b) => b & 0xFF), STATE = 0x62100010, FIRST = STATE + 30, GETTER = 0x400;
  // the functions at their places, each with the instructions the rule reads
  const code = (more = []) => {
    const img = new Uint8Array(0x600), put = (o, b) => img.set(b, o), call = (o, to) => [0xdd, ...le(to - o), 0, 4];
    const get = (o) => [0x00, ...call(o + 1, GETTER)];
    put(0x100, [...get(0x100), 0x8b, 0x00, 0xfc, 0x82, ...le(STATE - 1)]);          // target
    put(0x140, get(0x140)); put(0x160, [0x80, 0x01, 0xfc, 0x83, ...le(FIRST + 2)]); // the end test
    put(0x180, [0xfc, 0xac, ...le(FIRST + 2)]);                                     // back
    put(0x1a0, [...get(0x1a0), 0x00, 0xfc, 0x82, ...le(STATE - 1)]);                // begin
    put(0x1c0, [0xfc, 0xdc, ...le(STATE), 0x00, 0x85, 34, ...call(0x1c9, GETTER), 0x2c, 0x00, 0x80, 0xfc, 0x83, ...le(FIRST), 0xdf, 0, 4]);
    for (const [o, b] of more) put(o, b);
    return img;
  };
  // (target's clear stands two bytes farther than begin's: its move of the record)
  const img = code();
  img.set([0x00, ...[0xdd, ...le(GETTER - 0x101), 0, 4], 0x8b, 0x00, 0xfc, 0x82, ...le(STATE - 1)], 0x100);
  ok(J(focusSeries(img)) === J({ begin: 0x1a0, reset: 0x1c0, plan: 0x1dc, target: 0x100, end: 0x140, back: 0x180 }), `the functions: ${J(focusSeries(img))}`);
  ok(focusSeries(new Uint8Array(0x600)) === null, 'a build without them: null');
  const no = [code([[0x300, [0xfc, 0xac, ...le(FIRST + 2)]]]), code([[0x160, [0]]]), code([[0x1a0, [0x01]]])].map((i) => tried(() => focusSeries(i)));
  ok(no.every((e) => /^focusSeries: /.test(e)), `two returns, no store of the end test, a begin of another form: refused: ${J(no)}`);
  const at = (v = {}, o = {}) => {
    const all = { 7: 1, 43: 100, 30: 6, 31: 1, 5: 0, 50: 1, 51: 4, 52: 4, 53: 0, ...v };
    return Object.assign(Object.create(CamApp.prototype), { takepic_on: false, aebkt: null, log: [], drive_ids: { drive: 7, records: new Map([[1, { take: 1, cont: 2, silent: 0 }], [0, { take: 0 }]]),
      speed: { low: [41, 42], high: [43, 44] }, limit: { low: [null, null], high: [null, null] }, bracket: { ae: 30, menu: 31, auto: 5, frames: new Map([[6, { count: 3, step: 256 }]]) },
      focus: { onoff: 50, shots: 51, taken: 52, charge: 53 }, others: [['MODE_BRACKET_MF_ONOFF', 50, null]] }, s: { opts: {}, storage: null, lens: {}, lab: { get: (id) => all[id] } }, ...o });
  };
  const c = at();
  ok(c.focus_set() === 4 && c.aebkt_set() === null && tried(() => c.release_refused()) === null && J(c.release_series()) === J({ ms: 100, left: 4, whole: true, focus: true }), `taken, without the AE bracket: ${J(c.release_series())}`);
  const e148 = at({ 52: 0, 51: 9 });
  e148.drive_ids.bracket = { ...e148.drive_ids.bracket, menu: null, auto: null };
  ok(e148.focus_set() === 9, `without MODE_AUTOBKT the number of shots itself: ${e148.focus_set()}`);
  const off = at({ 50: 0, 30: 0 });
  off.drive_ids.bracket.frames.set(0, { count: 0, step: 0 });
  ok(off.focus_set() === 0 && off.aebkt_set() === null, `off, the switch on and no AE bracket: none: ${J(off.aebkt_set())}`);
  const stops = [at({ 52: 0 }), at({ 53: 1000 }), at({}, { takepic_on: true }), at({}, { s: { ...at().s, lens: null } })].map((x) => tried(() => x.release_refused()));
  ok(stops.every((e) => /^S-RELSEQ: MODE_BRACKET_MF_ONOFF \(setting 50\) at 1: its pictures are not modelled$/.test(e)), `not taken, a charge time, control camapp 3, S-LENS: ${J(stops)}`);
  ok(/^S-RELSEQ: Focus BKT with the drive \(setting 7\) at 0, no sequential/.test(tried(() => at({ 7: 0 }).release_series())), `a single drive: ${tried(() => at({ 7: 0 }).release_series())}`);
  return u;
}

export async function focusOldSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { settingIds } = await import('../src/lab/drive.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const open = async (shots, more = {}) => {
    const s = await openSession({ settle: 600, ...more });
    const p = s.player.session, ca = p.camapp, id = settingIds(p.lab.image), P = p.constructor, budget = P.SET_HOOKS;
    const steps = (l) => { for (const t of l) { const r = s.step(t); if (!r.ok) return `${t}: ${r.error}`; } return null; };
    // a setting by its setter; its rules read more values than set's budget allows
    const set = (property, v) => { P.SET_HOOKS = 200000; try { p.set(id(property), v); } finally { P.SET_HOOKS = budget; } ca.pump(); };
    const started = steps(['scene:on', 'scene:preset=chart']);
    p.set(MODE_RECVIEW, 0);
    ca.aebkt_write(SHOTS_AT, shots);
    set(BRACKET_MENU, 1); steps(['wait:300']); set(ONOFF, 1);
    ok(started === null && steps(['wait:500']) === null, `${MODEL}: the start: ${started}`);
    return { s, p, ca, steps, set, lens: p.lens };
  };
  // one press of S2 for ms: {stop, files: [{number, focus_m, exif}], at: the lens's positions}
  const press = (x, ms = 60) => {
    const n = x.ca.images.length, card = x.p.storage.card, stop = x.steps(['s1:down', 'wait:700']) ?? null, from = x.lens?.log.length ?? 0, start = x.lens?.mcu.position ?? null;
    const err = stop ?? x.steps(['s2:down', `wait:${ms}`, 's2:up', 's1:up', 'wait:2500']);
    const moves = (x.lens?.log.slice(from) ?? []).filter(([k]) => k === 'focus').map(([, d]) => Number(/-> (\d+) \(/.exec(d)?.[1]));
    const files = x.ca.images.slice(n).map((im) => {
      const v = openVolume((lba, c) => card.read(lba, c)), e = readExif(v.data(v.find(im.file.path.split('\\').slice(1).join('/')))).exif;
      return { number: im.number, focus_m: x.ca.views.get(im.release)?.capture?.focus_m, exif: J([e.get(0x829A), e.get(0x829D), e.get(0x8827)]) };
    });
    return { stop: err, files, at: [start, ...moves] };
  };
  const text = (r) => `${r.stop ?? 'no stop'}, ${r.files.length} files ${r.files.map((f) => `${f.number}: ${f.focus_m?.toFixed(2)} m`).join(', ')}, the lens ${r.at.join(', ')}`;
  const REFUSED = /MODE_BRACKET_MF_ONOFF \(setting \d+\) at 1: its pictures are not modelled/;
  {
    const x = await open(SHOTS);
    try {
      if (!x.lens) {
        const r = press(x);
        ok(REFUSED.test(r.stop ?? '') && r.files.length === 0, `${MODEL}, S-LENS: stops by name: ${text(r)}`);
        return u;
      }
      for (const again of ['', ', again']) {
        const r = press(x), at = r.at.slice(0, SHOTS);
        ok(r.stop === null && r.files.length === SHOTS && r.files.every((f, k) => f.number === r.files[0].number + k && f.exif === r.files[0].exif), `${MODEL}, ${SHOTS} shots${again}: ${text(r)}`);
        ok(at.every((v, k) => v === at[0] - STEP * k) && r.at.length === SHOTS + 1 && r.at.at(-1) === at[0], `${MODEL}${again}: equal steps of ${STEP}, and back: ${r.at}`);
        ok(r.files.every((f, k) => Math.abs(f.focus_m - (25 * 25 * 1000 / at[k] + 25) / 1000) < 0.01), `${MODEL}${again}: each file's focus where the lens stood: ${text(r)}`);
      }
      x.set(CHARGE, 1000); x.steps(['wait:300']);
      x.set(ONOFF, 0); x.steps(['wait:300']);
      const one = press(x);
      ok(one.stop === null && one.files.length === 1, `${MODEL}: off, a single picture: ${text(one)}`);
      const e = x.steps(['play', 'wait:1000']);
      ok(e === null && /^SS_PLAY/.test(x.p.lab.state_names.get(x.p.lab.state()) ?? ''), `${MODEL}: PLAY after it: ${e}, ${x.p.lab.state_names.get(x.p.lab.state())}`);
      x.steps(['play', 'wait:800']);
      x.set(ONOFF, 1); x.steps(['wait:300']);
      const charge = press(x);
      ok(REFUSED.test(charge.stop ?? '') && charge.files.length === 0, `${MODEL}, a charge time of 1 s stops by name: ${text(charge)}`);
    } catch (e) { ok(false, `${MODEL}: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
  }
  {
    const x = await open(SHOTS);
    try {
      x.steps(['scene:preset=chart,layer.0.depth_m=8', 'scene:focus_m=8']);
      const r = press(x);
      ok(r.stop === null && r.files.length > 1 && r.files.length < SHOTS && r.at.at(-2) === 0, `${MODEL}, a far scene: the series ends at the range's end: ${text(r)}`);
    } catch (e) { ok(false, `${MODEL}, a far scene: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
  }
  {
    const x = await open(SHOTS);
    try {
      x.lens.mcu.stuck = true;
      const r = press(x);
      ok(/Focus BKT: the lens did not move for the next frame/.test(r.stop ?? '') && r.files.length === 1, `${MODEL}, the lens stuck: ${text(r)}`);
    } catch (e) { ok(false, `${MODEL}, the lens stuck: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
  }
  {
    const x = await open(SHOTS, { camapp: '3' });
    try {
      const r = press(x);
      ok(REFUSED.test(r.stop ?? '') || /MODE_BRACKET_MF_ONOFF .* is not modelled under control camapp 3/.test(r.stop ?? ''), `${MODEL}, control camapp 3: stops by name: ${text(r)}`);
    } catch (e) { ok(false, `${MODEL}, control camapp 3: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
  }
  return u;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0;
  for (const [name, fn] of process.argv.includes('--units') ? [['units', focusOldUnits]] : [['units', focusOldUnits], [process.env.OM_EMU_MODEL, focusOldSession]]) {
    const r = await fn();
    console.log(`Focus BKT on the bodies before the OM-1, ${name}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((b) => console.log('  ', b));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
