// Focus BKT under control camapp 1 and 3 on the bodies before the OM-1 with the lens on the mount native: E144 and E148, and
// with OM_EMU_LENS=native E139, E134, E125, E137, E140 and E142 (src/lab/focusbkt.mjs, S-RELSEQ's series in
// src/lab/camapp.mjs, src/fw/facts-focus.mjs, src/fw/facts-lens.mjs; docs/model-survey.md findings 207, 215 and 220):
//   focusOldUnits    (firmware-free) the rule over made-up code, and when S-RELSEQ takes the series; the
//                    lens that stays: the series' end at the range's end, a stop by name elsewhere
//   focusOldSession  (firmware: OM_EMU_MODEL, E144 by default) with Focus BKT on and four shots, one short press of S2
//                    writes four files, one after the other, each focused one step farther than the one before, and
//                    the lens goes back; a second one the same; at the far end of the lens's range the series ends
//                    early, from infinity after a second file of the same focus; a charge time stops by name; off, a single picture; PLAY: under both.
//                    Of a scene with fine checks at 3 m and at 60 m, the steps at their widest, the first ones get softer
//                    in the files and the second ones sharper. Control: a lens that takes the drive and does not move stops the
//                    series at its second picture. With S-LENS (E125 without the option) the release stops by name
//                    with no file. E140 and E142 have it at the mode dial's AP alone: chosen there by the keys it takes
//                    eight, the first where S1 focused and the others from near to far, the lens's list of targets; from
//                    the near end of the range the first target is held there, and the series has its eight files too
//   node emu/test/test_focusbkt_old.mjs [--units]          (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
process.env.OM_EMU_CARD ??= 'off';

// [body, OM_EMU_LENS or null for the body's own]
export const FOCUS_OLD_RUNS = [['E144', null], ['E148', null], ['E139', 'native'], ['E134', 'native'], ['E125', 'native'], ['E137', 'native'], ['E140', 'native'],
  ['E142', 'native'], ['E125', null]];
const J = JSON.stringify, SHOTS = 4, MODE_RECVIEW = 19, STEP = 40;
const BRACKET_MENU = 37873, ONOFF = 36241, SHOTS_AT = 36274, CHARGE = 62274, DIFFERENTIAL = 38705;       // the settings' properties
// the bodies that have it at the mode dial's AP alone: the dial's place; Focus Bracketing is the ninth title there (X)
const AP = { E140: 2, E142: 8 }, AP_FOCUS = 8, AP_SHOTS = 8, AP_STEP = 80;

function checker() {
  const u = { checks: 0, bad: [], ok: (cond, what) => { u.checks++; if (!cond) u.bad.push(what); } };
  return u;
}

export async function focusOldUnits() {
  const u = checker(), { ok } = u;
  const { focusSeries, focusOpenBlock } = await import('../src/fw/facts-focus.mjs');
  const { CamApp, CAMAPP_STAND_INS } = await import('../src/lab/camapp.mjs');
  // what a session shows of S-TAKEPIC: the custom self timer and this series among what it takes, not what it refuses
  const [, takes, refuses] = /^(.*?finding 210\))(.*?refused by name)/.exec(CAMAPP_STAND_INS['S-TAKEPIC'])?.[2].match(/^(.*); and ([^;]*refused by name)$/) ?? [];
  ok(/E125's custom self timer with an AF/.test(takes) && /Focus BKT's lens drives/.test(takes) && refuses && !/self timer|the other brackets/.test(refuses), `S-TAKEPIC's text: takes ${takes}; refuses ${refuses}`);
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
  // the driver's request block in target: its byte 13 left open, cleared, or in no known form
  const open = [0x80, 0x14, 0xf8, 0x51, 0x08, 0xf8, 0x43, 0x14, 0xf8, 0x71, 0x06, 0x00, 0x42, 0x68, 0xdd], whole = [...open.slice(0, 12), 0xf8, 0x51, 0x09, ...open.slice(12)];
  const block = (b) => { const i = img.slice(); i.set(b, 0x118); try { return focusOpenBlock(i); } catch (e) { return e.message; } };
  ok(block(open) === 0x118 + 14 && block(whole) === null && /neither of the two known forms/.test(block([])) && focusOpenBlock(new Uint8Array(0x600)) === null, `the block: ${J([block(open), block(whole), block([])])}`);
  const no = [code([[0x300, [0xfc, 0xac, ...le(FIRST + 2)]]]), code([[0x160, [0]]]), code([[0x1a0, [0x01]]])].map((i) => tried(() => focusSeries(i)));
  ok(no.every((e) => /^focusSeries: /.test(e)), `two returns, no store of the end test, a begin of another form: refused: ${J(no)}`);
  // the next frame: the end test's answer, where the lens stands and goes
  const { FocusSeries } = await import('../src/lab/focusbkt.mjs'), { LensMcu } = await import('../src/lab/lensmcu.mjs');
  const next = (from, to, end) => tried(() => {
    const mcu = Object.assign(Object.create(LensMcu.prototype), { position: from, driven: null, near: () => 6250 }), x = Object.assign(Object.create(FocusSeries.prototype), { s: { lens: { mcu } }, step: 40, positions: [from], last: false, plan: () => 40, call: (fn) => ({ d0: fn === 'end' ? end : 0 }), drive: () => { mcu.position = mcu.driven = to; } });
    return [x.next(), ...x.positions].join();
  });
  const STAYS = /the lens did not move for the next frame/;
  ok(next(80, 40, 0) === 'false,80,40' && next(3, 0, 1) === 'true,3,0' && next(0, 0, 1) === 'true,0,0', `the next frame, the range's end, and the lens there already: ${[next(80, 40, 0), next(3, 0, 1), next(0, 0, 1)].join(' | ')}`);
  ok(STAYS.test(next(80, 80, 0)) && STAYS.test(next(80, 80, 1)) && STAYS.test(next(0, 0, 0)), 'control: a lens that stays anywhere else, or without the end test\'s answer, stops by name');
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
  const kept = at({}, { takepic_on: true });
  kept.s.storage = { rec: { old_shot: {} } };
  ok(kept.focus_set() === 4, `control camapp 3, the requests S-TAKEPIC keeps: ${kept.focus_set()}`);
  const stops = [at({ 52: 0 }), at({ 53: 1000 }), at({}, { takepic_on: true }), at({}, { s: { ...at().s, lens: null } })].map((x) => tried(() => x.release_refused()));
  ok(stops.every((e) => /^S-RELSEQ: MODE_BRACKET_MF_ONOFF \(setting 50\) at 1: its pictures are not modelled$/.test(e)), `not taken, a charge time, control camapp 3 with a TAKE_MAIN that runs, S-LENS: ${J(stops)}`);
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
  const { stackScene, stackFile } = await import('./test_focusbkt.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const { halfAfIds } = await import('../src/lab/camapp.mjs');
  // the sharp plane of a series' files, of a scene with fine checks at 3 m, where it starts, and at 60 m: each file's
  // contrast at both
  const planes = async (x, press) => {
    stackScene(SC, x.p.scene, true);
    const e = x.steps(['scene:ev=7', ...(x.near ?? []), 'wait:500']), r = press(), card = x.p.storage.card, v = openVolume((lba, c) => card.read(lba, c)), sd = [];
    for (const f of r.files) sd.push((await stackFile(v.data(v.find(f.path.split('\\').slice(1).join('/'))))).sd);
    return { e, r, at3: sd.map((f) => f.middle), at60: sd.map((f) => f.far) };
  };
  // (within the depth of field a contrast stays as it is: never less, and twice as much at the end)
  const rising = (l) => l.every((n, i) => i === 0 || n > 0.95 * l[i - 1]) && l.at(-1) > 2 * l[0], falling = (l) => rising(l.slice().reverse()), told = (s) => `the checks' contrast at 3 m ${s.at3.map((n) => n.toFixed(1))}, at 60 m ${s.at60.map((n) => n.toFixed(1))}`;
  const open = async (shots, more = {}) => {
    const s = await openSession({ settle: 600, ...more });
    const p = s.player.session, ca = p.camapp, id = settingIds(p.lab.image), P = p.constructor, budget = P.SET_HOOKS;
    const steps = (l) => { for (const t of l) { const r = s.step(t); if (!r.ok) return `${t}: ${r.error}`; } return null; };
    // a setting by its setter; its rules read more values than set's budget allows
    const set = (property, v) => { P.SET_HOOKS = 200000; try { p.set(id(property), v); } finally { P.SET_HOOKS = budget; } ca.pump(); };
    const started = steps(['scene:on', 'scene:preset=chart']);
    p.set(MODE_RECVIEW, 0);
    // (E134 starts with MODE_LOCK_SAF 2, the AF on another button: S1 to run it)
    // (E134 again under 3, where the application's own sequence reads it and half_af() asks nothing)
    const { lock_saf } = halfAfIds();
    if (more.camapp !== '3') {
      if (!ca.half_af()) p.set_group(lock_saf, [0]);
      ok(ca.half_af(), `${MODEL}: S1 runs an AF`);
    } else if (lock_saf !== undefined && p.lab.get(lock_saf) !== 0) p.set_group(lock_saf, [0]);
    if (AP[MODEL] !== undefined && p.lens) {
      steps([`switch:mode_dial=${AP[MODEL]}`, 'wait:1500', 'ok', 'wait:800', ...Array(AP_FOCUS).fill(['right', 'wait:300']).flat(), 'ok', 'wait:1000']);
      ok(p.lab.get(id(ONOFF)) === 1 && ca.focus_set() === AP_SHOTS, `${MODEL}: Focus Bracketing chosen at AP: the switch ${p.lab.get(id(ONOFF))}, ${ca.focus_set()} shots`);
    } else {
      ca.aebkt_write(SHOTS_AT, shots);
      set(BRACKET_MENU, 1); steps(['wait:300']); set(ONOFF, 1);
    }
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
      return { number: im.number, path: im.file.path, focus_m: x.ca.views.get(im.release)?.capture?.focus_m, exif: J([e.get(0x829A), e.get(0x829D), e.get(0x8827)]) };
    });
    return { stop: err, files, at: [start, ...moves] };
  };
  const text = (r) => `${r.stop ?? 'no stop'}, ${r.files.length} files ${r.files.map((f) => `${f.number}: ${f.focus_m?.toFixed(2)} m`).join(', ')}, the lens ${r.at.join(', ')}`;
  // control camapp 1 (S-RELSEQ's series), then 3 (the application's own requests, S-TAKEPIC's run)
  for (const camapp of ['1', '3']) {
    const REFUSED = camapp === '1' ? /MODE_BRACKET_MF_ONOFF \(setting \d+\) at 1: its pictures are not modelled$/ : /S-TAKEPIC: .*: MODE_BRACKET_MF_ONOFF \(setting \d+\) at 1 is not modelled under control camapp 3/;
    const ended = (x) => camapp === '1' || (!x.ca.takepic_run && !x.ca.takepic_held && x.ca.takepic_shots.size === 0);
    if (AP[MODEL] !== undefined && process.env.OM_EMU_LENS === 'native') {
      const x = await open(null, { camapp });
      try {
        const list = (r) => r.at.slice(1, AP_SHOTS), want = Array.from({ length: AP_SHOTS - 1 }, (_, k) => AP_STEP * (AP_SHOTS - 1 - k));
        const r = press(x), s = await planes(x, () => press(x));
        for (const [t, q] of [['', r], [', again', s.r]]) {
          ok(q.stop === null && q.files.length === AP_SHOTS && q.files.every((f, k) => f.number === q.files[0].number + k), `${MODEL}, camapp ${camapp}, AP's Focus Bracketing${t}: ${text(q)}`);
          ok(q.at.at(-1) === q.at[0] && ended(x) && q.files.every((f, k) => Math.abs(f.focus_m - (25 * 25 * 1000 / q.at[k] + 25) / 1000) < 0.01), `${MODEL}, camapp ${camapp}${t}: back, and each file's focus where the lens stood: ${text(q)}`);
        }
        ok(J(list(r)) === J(want), `${MODEL}, camapp ${camapp}: the targets ${list(r)}, not ${want}`);
        ok(s.e === null && rising(s.at60.slice(1)) && falling(s.at3.slice(1)), `${MODEL}, camapp ${camapp}, the sharp plane from near to far: ${told(s)}`);
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
      const y = await open(null, { camapp });
      try {
        y.lens.mcu.stuck = true;
        const r = press(y);
        ok(/Focus BKT: the lens did not move for the next frame/.test(r.stop ?? '') && r.files.length === 1, `${MODEL}, camapp ${camapp}, the lens stuck: ${text(r)}`);
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}, the lens stuck: ${String(e.stack).slice(0, 700)}`); } finally { y.s.close(); }
      // the near end of the lens's range, 0.5 m at 100 mm: the first target is held there, then a step apart (no move for it)
      const z = await open(null, { camapp, lens: 'olympus-12-100-4' });
      try {
        const e = z.steps(['scene:focal_mm=100', 'scene:preset=chart,layer.0.depth_m=0.4', 'scene:focus_m=0.4']), near = z.lens.mcu.near(), r = press(z), to = r.at.slice(1, -1), step = near - to[0];
        ok(e === null && r.stop === null && r.files.length === AP_SHOTS && r.at[0] === near && r.at.at(-1) === near && ended(z), `${MODEL}, camapp ${camapp}, from the near end ${near}: ${text(r)}`);
        ok(step > 0 && J(to) === J(Array.from({ length: AP_SHOTS - 2 }, (_, k) => near - (k + 1) * step)), `${MODEL}, camapp ${camapp}, from the near end: the targets ${to}`);
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}, from the near end: ${String(e.stack).slice(0, 700)}`); } finally { z.s.close(); }
      continue;
    }
    {
      const x = await open(SHOTS, { camapp });
      try {
        // (by the body and the option, not by what is on its mount: a lens lost would make this test S-LENS's)
        const native = ['E144', 'E148'].includes(MODEL) || process.env.OM_EMU_LENS === 'native';
        ok(Boolean(x.lens) === native, `${MODEL}, camapp ${camapp}: the lens on the mount is ${x.lens ? 'native' : 'S-LENS'}, want ${native ? 'native' : 'S-LENS'}`);
        if (Boolean(x.lens) !== native) continue;
        if (!native) {
          const r = press(x);
          ok(REFUSED.test(r.stop ?? '') && r.files.length === 0, `${MODEL}, camapp ${camapp}, S-LENS: stops by name: ${text(r)}`);
          continue;
        }
        // (under 3 S1's own AF moves the lens: a subject near enough for four steps)
        if (camapp === '3') x.steps(['scene:preset=chart,layer.0.depth_m=1', 'scene:focus_m=1']);
        for (const again of ['', ', again']) {
          const r = press(x), at = r.at.slice(0, SHOTS);
          ok(r.stop === null && r.files.length === SHOTS && r.files.every((f, k) => f.number === r.files[0].number + k && f.exif === r.files[0].exif), `${MODEL}, camapp ${camapp}, ${SHOTS} shots${again}: ${text(r)}`);
          ok(at.every((v, k) => v === at[0] - STEP * k) && r.at.length === SHOTS + 1 && r.at.at(-1) === at[0] && ended(x), `${MODEL}, camapp ${camapp}${again}: equal steps of ${STEP}, and back: ${r.at}`);
          ok(r.files.every((f, k) => Math.abs(f.focus_m - (25 * 25 * 1000 / at[k] + 25) / 1000) < 0.01), `${MODEL}, camapp ${camapp}${again}: each file's focus where the lens stood: ${text(r)}`);
        }
        x.set(CHARGE, 1000); x.steps(['wait:300']);
        x.set(ONOFF, 0); x.steps(['wait:300']);
        const one = press(x);
        ok(one.stop === null && one.files.length === 1 && ended(x), `${MODEL}, camapp ${camapp}: off, a single picture: ${text(one)}`);
        const e = x.steps(['play', 'wait:1000']);
        ok(e === null && /^SS_PLAY/.test(x.p.lab.state_names.get(x.p.lab.state()) ?? ''), `${MODEL}, camapp ${camapp}: PLAY after it: ${e}, ${x.p.lab.state_names.get(x.p.lab.state())}`);
        x.steps(['play', 'wait:800']);
        x.set(ONOFF, 1); x.steps(['wait:300']);
        const charge = press(x);
        ok(REFUSED.test(charge.stop ?? '') && charge.files.length === 0, `${MODEL}, camapp ${camapp}, a charge time of 1 s stops by name: ${text(charge)}`);
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
    }
    {
      const x = await open(SHOTS, { camapp });
      try {
        x.steps(['scene:preset=chart,layer.0.depth_m=8', 'scene:focus_m=8']);
        const r = press(x);
        ok(r.stop === null && r.files.length > 1 && r.files.length < SHOTS && r.at.at(-2) === 0 && ended(x), `${MODEL}, camapp ${camapp}, a far scene: the series ends at the range's end: ${text(r)}`);
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}, a far scene: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
    }
    {
      // the lens at the end already (position 0, beyond some 1250 m): the firmware's target stays there, and its end
      // test ends the series
      const x = await open(SHOTS, { camapp });
      try {
        x.steps(['scene:preset=chart,layer.0.depth_m=3000', 'scene:focus_m=3000']);
        for (const again of ['', ', again']) {
          const r = press(x);
          ok(r.stop === null && r.files.length === 2 && r.at.length > 0 && r.at.every((v) => v === 0) && ended(x), `${MODEL}, camapp ${camapp}, from infinity${again}: two files of one focus, the lens at 0: ${text(r)}`);
        }
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}, the range's end from the start: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
    }
    {
      const x = await open(SHOTS, { camapp });
      try {
        x.set(DIFFERENTIAL, 10);
        if (camapp === '3') x.near = ['scene:focus_m=3'];                            // (S1's own AF: to the near checks)
        const f = await planes(x, () => press(x));
        ok(f.e === null && f.r.stop === null && f.r.files.length === SHOTS && ended(x) && rising(f.at60) && falling(f.at3), `${MODEL}, camapp ${camapp}, the sharp plane from 3 m on: ${text(f.r)}; ${told(f)}`);
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}, the sharp plane: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
    }
    {
      const x = await open(SHOTS, { camapp });
      try {
        x.lens.mcu.stuck = true;
        const r = press(x);
        ok(/Focus BKT: the lens did not move for the next frame/.test(r.stop ?? '') && r.files.length === 1 && r.at[0] > 0, `${MODEL}, camapp ${camapp}, the lens stuck: ${text(r)}`);
      } catch (e) { ok(false, `${MODEL}, camapp ${camapp}, the lens stuck: ${String(e.stack).slice(0, 700)}`); } finally { x.s.close(); }
    }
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
