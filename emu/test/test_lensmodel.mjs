// The lens model on the mount (src/lab/lenses.mjs; play.mjs lens_model_option; camapp.mjs S-LENS lens_mount and
// lens_zoom; lensmcu.mjs; scene.mjs mountLens; docs/hle-gaps/4.4.md 4.4.12):
//   lensmodelUnits    (firmware-free) the catalogue: every lens has its brand in its name, a record name of at most 31
//                     characters, an ID of its own, at most 32 zoom steps and a widest f-number that never opens as the
//                     focal length grows; the 12-40 keeps F2.8-F22 (761 / 2283) at every step; the 12-50 EZ is
//                     exiftool's LensType "0 10 10" with F3.5 at 12 mm (925), Imaging Resource's F5.1 at 25 mm (1203)
//                     and F6.3 at 50 mm (1360), those three measured and the steps between estimated; a range table
//                     (the Lumix 14-140 F3.5-5.6) leaves no step estimated; a prime has one step; an unknown key is
//                     refused with the keys; a command line's lens (lensKeyOf, play.mjs --lens) may be a part of a key.
//                     S-SCENE with the 12-50 mounted: the focal length held to 12..50, the widest f-number the nearest
//                     step's, a set f/2.8 held at it, the estimated flags carried. The aperture asked for as the camera
//                     keeps it (an OM-5 II with the Lumix 12-60, by the user): F3.5 asked at 12 mm follows the widest
//                     at every focal length, F5.6 asked at 60 mm stays F5.6 at 12 mm, the widest asked at 28 mm stays
//                     below and follows the widest above, back and forth; the value asked and the focal length it was
//                     asked at do not move with the zoom, a lens mounted takes the scene's aperture as asked at its
//                     focal length; without a lens
//                     asked for the focal length and aperture stay free (a built-in lens: test_zoom.mjs). S-LENSMCU as the 12-50: its
//                     characteristics carry each step's apertures and its state the zoom step's aperture wide open
//   lensmodelSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E118 in a process of its own) with
//                     S-LENS's 12-50 (OM_EMU_LENS_MODEL=olympus-12-50-3.5-6.3), then the native lens as it, and the scene's live view at EV 7, dim
//                     enough that the plan opens the lens wide: the record's L_ID is the 12-50's and its name is the
//                     lens's record name; at 12, 25 and 50 mm the driver's derived apertures (0x6182d09e / 0x6182d0a0)
//                     are the step's (925, 1203, 1360 / 2283), the plan's Av is never wider than the step's and is the
//                     step's at 50 mm (F6.3), and the captured focal length is the step's; back at 12 mm the plan is as
//                     at the start. A prime, the 45mm F1.8 (one zoom step): mounted, its ID and name in the record,
//                     F1.8
//                     (434) derived and the focal length 45 mm whatever the scene's. Control: the 12-40 (the default
//                     lens) at 50 mm, its tele end of 40 mm, keeps the derive at 761 and the plan near F2.8
//   node emu/test/test_lensmodel.mjs [--units] [--session]          (OM_EMU_MODEL=E118 for the session)
const J = JSON.stringify;
const AP_RANGE = [0x6182D09E, 0x6182D0A0], RECORD_GETTER = 0x5012EEFB;

export async function lensmodelUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { LENSES, BRANDS, DEFAULT_LENS, lensOf, lensKeyOf, stepOf, apertures, apexOf } = await import('../src/lab/lenses.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const { LensMcu } = await import('../src/lab/lensmcu.mjs');
  // the catalogue
  const L40 = lensOf('olympus-12-40-2.8'), L50 = lensOf('olympus-12-50-3.5-6.3'), all = Object.values(LENSES);
  ok(DEFAULT_LENS === 'olympus-12-40-2.8' && lensOf() === L40, `the default lens is the 12-40: ${DEFAULT_LENS}`);
  ok(apexOf(2.8) === 761 && apexOf(22) === 2283, `APEX x 256: F2.8 761, F22 2283: ${apexOf(2.8)}, ${apexOf(22)}`);
  ok(all.length >= 70 && J(BRANDS) === J(['Olympus / OM System', 'Panasonic / Leica', 'Sigma', 'Tamron']), `the catalogue: ${all.length} lenses, ${J(BRANDS)}`);
  const brandOk = (L) => /^(Olympus|OM System|Panasonic|Sigma|Tamron) /.test(L.name) && L.brand.split(' / ').some((b) => L.name.startsWith(b));
  ok(all.every(brandOk), `every name has its brand: ${J(all.filter((L) => !brandOk(L)).map((L) => L.name))}`);
  ok(all.every((L) => L.record.length >= 1 && L.record.length <= 31), 'every record name fits L_NAME[32] with its end');
  ok(new Set(all.map((L) => J(L.id))).size === all.length && new Set(all.map((L) => L.name)).size === all.length, 'an ID and a name of its own for every lens');
  ok(all.every((L) => L.zoom.length >= 1 && L.zoom.length <= 32 && L.zoom.length === L.wide.length && L.zoom.length === L.est.length
    && L.zoom.every((f, z) => z === 0 || f > L.zoom[z - 1]) && L.wide.every((n, z) => z === 0 || n >= L.wide[z - 1])),
  'every lens: 1..32 zoom steps, rising, a widest f-number per step that never opens');
  ok(all.every((L) => L.estimated === L.est.some(Boolean)) && all.filter((L) => L.zoom.length === 1).every((L) => !L.estimated), 'a prime is never estimated');
  ok(J(L40.zoom) === J([12, 14, 17, 20, 25, 30, 35, 40]), `the 12-40, the default lens, keeps the lab's zoom steps, S-SCENE's 25 mm among them: ${J(L40.zoom)}`);
  ok(L40.zoom.every((_, z) => J(apertures(L40, z)) === J([761, 2283])) && !L40.estimated, 'the 12-40: F2.8-F22 at every step, none estimated');
  ok(J(L50.id) === J([0, 0, 0x10, 0x10, 0, 0]) && L50.name === 'Olympus M.Zuiko Digital ED 12-50mm F3.5-6.3 EZ' && L50.record === 'OLYMPUS M.12-50mm F3.5-6.3'
    && L50.zoom[0] === 12 && L50.zoom.at(-1) === 50, `the 12-50: LensType "0 10 10", its names and 12..50 mm: ${J([L50.id, L50.name, L50.record, L50.zoom])}`);
  const wide50 = L50.zoom.map((_, z) => apertures(L50, z)[0]), z25 = L50.zoom.indexOf(25);
  ok(wide50[0] === 925 && wide50[z25] === 1203 && wide50.at(-1) === 1360 && wide50.every((v, z) => z === 0 || v > wide50[z - 1]) && L50.zoom.every((_, z) => apertures(L50, z)[1] === 2283),
    `the 12-50: F3.5 (925) at 12 mm, F5.1 (1203) at 25 mm, F6.3 (1360) at 50 mm, narrowing at each step, F22 at all: ${J(wide50)}`);
  ok(L50.est.every((e, z) => e === ![12, 25, 50].includes(L50.zoom[z])), `the 12-50: measured at 12, 25 and 50 mm, estimated between: ${J(L50.est)}`);
  const L140 = lensOf('panasonic-14-140-3.5-5.6'), P45 = lensOf('olympus-45-1.8');
  ok(!L140.estimated && L140.wide[L140.zoom.indexOf(19)] === 3.7 && L140.wide[L140.zoom.indexOf(25)] === 3.7, `a range table leaves no step estimated: ${J([L140.zoom, L140.wide])}`);
  ok(J(P45.zoom) === J([45]) && J(apertures(P45, 0)) === J([434, 2283]), `a prime: one step, its own f-numbers: ${J([P45.zoom, P45.wide])}`);
  let refused = null;
  try { lensOf('7-14'); } catch (e) { refused = e.message; }
  ok(/olympus-12-40-2\.8/.test(refused ?? '') && /tamron-14-150/.test(refused ?? ''), `an unknown lens model is refused with the keys: ${refused?.slice(0, 120)}`);
  const named = (t) => { try { return lensKeyOf(t); } catch (e) { return e.message; } };
  ok(all.every((L) => named(L.key) === L.key) && named('12-50') === 'olympus-12-50-3.5-6.3' && named('150-600') === 'olympus-150-600-5-6.3' && named('none') === '',
    `a command line's lens: every key itself, a part only one key has, none: ${J([named('12-50'), named('150-600'), named('none')])}`);
  ok(/^12-60: one of leica-12-60-2\.8-4, panasonic-12-60-3\.5-5\.6$/.test(named('12-60')) && /no such lens/.test(named('13-37')) && /no such lens/.test(named('')),
    `a part of two keys names them, an unknown or empty one is refused: ${J([named('12-60'), named('13-37'), named('')])}`);
  const { parsePlayArgs } = await import('../host/playcli.mjs');
  const arg = (...v) => { try { return parsePlayArgs(v).lens; } catch (e) { return e.message; } };
  ok(arg() === null && arg('--lens', '12-50') === 'olympus-12-50-3.5-6.3' && arg('--lens', 'none') === '' && arg('--lens', 'list') === 'list'
    && arg('--lens', '12-50', '--lens', 'none') === '' && /^--lens 12-60: one of /.test(arg('--lens', '12-60')) && !('lens' in JSON.parse(J(parsePlayArgs(['--lens', '12-50'])))),
  `play.mjs --lens: not given, a part of a key, none, list, the last one wins, a refusal, not among session.json's args: ${J([arg('--lens', '12-50'), arg('--lens', '12-60')])}`);
  // the lens in the session log: session.json's lens_model, and a --replay with another lens, or with one where the log
  // has none (and the other way round), refused; by the Player's run() too, before a session starts
  const { Player, replayLensRefusal } = await import('../src/lab/player.mjs');
  const logOf = (lens_model) => {
    const files = {}, pl = new Player({ idle: 'off', out: '/tmp', tab: '7,1,1' }, { wallClock: () => 0, lens_model, logSink: (f, t) => { files[f] = t; } });
    pl.write_log();
    return files['session.json'];
  };
  const with50 = logOf(L50.key), without = logOf(''), why = (text, lens, f = 'd/session.json') => replayLensRefusal(f, text, lens);
  ok(JSON.parse(with50).lens_model === L50.key && !('lens_model' in JSON.parse(without)), `session.json names the lens asked for, and none without one: ${J([JSON.parse(with50).lens_model, JSON.parse(without).lens_model])}`);
  ok(why(with50, L50.key) === null && why(without, null) === null && why('{', L50.key) === null && why('{"input":{}}\n', L50.key, 'd/session.jsonl') === null,
    'a log of the same lens replays; a malformed one and a session.jsonl are not checked');
  ok(/ran with the lens .*12-50.*refused with none \(give --lens olympus-12-50-3\.5-6\.3\)$/.test(why(with50, null) ?? '') && /refused with .*45-1\.8/.test(why(with50, 'olympus-45-1.8') ?? '')
    && /ran with no lens asked for: refused with .*12-50.*\(give --lens none\)$/.test(why(without, L50.key) ?? ''), `a log of another lens is refused: ${J([why(with50, null), why(without, L50.key)])}`);
  let run = null;
  try { new Player({ idle: 'off', out: '/tmp', tab: '7,1,1', replay: 'd/session.json' }, { wallClock: () => 0, lens_model: 'olympus-45-1.8', readReplay: () => with50 }).run(); } catch (e) { run = e.message; }
  ok(run === why(with50, 'olympus-45-1.8'), `the Player refuses it too: ${run}`);
  ok(stepOf(L50, 27) === z25 + 1 && stepOf(L50, 49) === L50.zoom.length - 1 && stepOf(L50, 5) === 0, 'the nearest zoom step');
  // S-SCENE with the 12-50 on the mount
  let sc = SC.mountLens(SC.defaultScene(), L50);
  ok(sc.lens.focal_mm === 25 && sc.lens.max_aperture === 5.1 && sc.lens.aperture === 5.1 && sc.lens.mount.step_mm === 25 && J(sc.lens.mount.est) === J(L50.est),
    `mounted at the default 25 mm: f/5.1 wide open, the default f/2.8 held at it, the estimated flags carried: ${J(sc.lens)}`);
  sc = SC.applySceneChange(sc, { focal_mm: 150 });
  ok(sc.lens.focal_mm === 50 && sc.lens.max_aperture === 6.3 && sc.lens.aperture === 6.3, `150 mm is held at the tele end, f/6.3: ${J(sc.lens)}`);
  sc = SC.applySceneChange(sc, { focal_mm: 8, aperture: 2.8 });
  ok(sc.lens.focal_mm === 12 && sc.lens.max_aperture === 3.5 && sc.lens.aperture === 3.5, `8 mm at the wide end, f/2.8 held at f/3.5: ${J(sc.lens)}`);
  sc = SC.applySceneChange(sc, { aperture: 8 });
  ok(sc.lens.aperture === 8, `f/8 is kept: ${sc.lens.aperture}`);
  sc = SC.applySceneChange(sc, { focal_mm: 50 });
  ok(sc.lens.aperture === 8 && sc.lens.max_aperture === 6.3, `f/8 stays at 50 mm: ${J(sc.lens)}`);
  // the aperture asked for, as the camera keeps it (an OM-5 II with the Lumix 12-60 F3.5-5.6, by the user): the value
  // is never wider than the lens allows where it is asked, and the aperture in use is that value held to the widest at
  // each focal length. Each case asks at one focal length, then sweeps every zoom step down to 12 mm, up to 60 mm and
  // down again, checking the aperture in use at each against max(asked, widest there)
  const P60 = lensOf('panasonic-12-60-3.5-5.6');
  // its widest f-numbers as measured on a user's lens, each from its focal length to the next one's: none estimated
  const meas = [[12, 3.5], [14, 3.6], [16, 3.7], [17, 3.8], [19, 3.9], [21, 4.1], [22, 4.2], [24, 4.3], [27, 4.5], [29, 4.7], [31, 4.9], [32, 5],
    [34, 5.1], [35, 5.2], [37, 5.3], [39, 5.4], [41, 5.5], [42, 5.5], [43, 5.6], [50, 5.6], [60, 5.6]];
  ok(!P60.estimated && P60.zoom.length <= 32 && meas.every(([f, n]) => P60.wide[stepOf(P60, f)] === n),
    `the Lumix 12-60 F3.5-5.6 as measured, at every focal length: ${J(meas.map(([f]) => [f, P60.wide[stepOf(P60, f)]]))}`);
  const O600 = lensOf('olympus-150-600-5-6.3');
  const meas600 = [[150, 5], [157, 5], [158, 5.2], [172, 5.2], [173, 5.3], [190, 5.4], [200, 5.5], [230, 5.6], [260, 5.7], [280, 5.8], [320, 5.9],
    [360, 6], [400, 6.1], [450, 6.2], [473, 6.3], [540, 6.3], [600, 6.3]];
  ok(!O600.estimated && O600.zoom.length <= 32 && meas600.every(([f, n]) => O600.wide[stepOf(O600, f)] === n),
    `the M.Zuiko 150-600 as measured, at every focal length: ${J(meas600.map(([f]) => [f, O600.wide[stepOf(O600, f)]]))}`);
  const sweep = (at, ask) => {
    let x = SC.applySceneChange(SC.applySceneChange(SC.mountLens(SC.defaultScene(), P60), { focal_mm: at }), { aperture: ask });
    const kept = x.lens.mount.set_aperture, path = [...P60.zoom].reverse().concat(P60.zoom, [...P60.zoom].reverse());
    const seen = path.map((f) => { x = SC.applySceneChange(x, { focal_mm: f }); return [f, x.lens.aperture]; });
    return { kept, seen, ok: seen.every(([f, n]) => n === Math.max(kept, P60.wide[P60.zoom.indexOf(f)])) };
  };
  const z28 = P60.zoom.indexOf(28), w28 = P60.wide[z28];
  const c12 = sweep(12, 3.5), c60 = sweep(60, 5.6), c28 = sweep(28, w28), cWide = sweep(60, 1.4);
  ok(c12.kept === 3.5 && c12.ok && c12.seen.every(([f, n]) => n === P60.wide[P60.zoom.indexOf(f)]),
    `the 12-60, F3.5 asked at 12 mm: the widest at every focal length, back and forth: ${J(c12.seen)}`);
  ok(c60.kept === 5.6 && c60.ok && c60.seen.every(([, n]) => n === 5.6), `F5.6 asked at 60 mm: F5.6 at every focal length, 12 mm too: ${J(c60.seen)}`);
  const below = c28.seen.filter(([f]) => f <= 28), above = c28.seen.filter(([f]) => f > 28);
  ok(c28.kept === w28 && c28.ok && below.every(([, n]) => n === w28) && above.every(([f, n]) => n === Math.max(w28, P60.wide[P60.zoom.indexOf(f)]))
    && above.some(([, n]) => n > w28) && c28.seen.at(-1)[1] === w28,
  `F${w28} asked at 28 mm (its widest there): kept below 28 mm, the widest above it where wider, rising then falling back to F${w28}: ${J(c28.seen)}`);
  ok(cWide.kept === 5.6 && cWide.ok, `F1.4 asked at 60 mm is F5.6, the widest there, and kept so: ${J([cWide.kept, cWide.seen.slice(0, 3)])}`);
  // the value asked for and the focal length it was asked at do not move with the zoom (the page shows them, "f/4.7 at
  // 28 mm"); only the aperture in use, the camera's display, does
  let held = SC.applySceneChange(SC.applySceneChange(SC.mountLens(SC.defaultScene(), P60), { focal_mm: 28 }), { aperture: w28 });
  const heldSeen = [42, 60, 12, 35].map((f) => { held = SC.applySceneChange(held, { focal_mm: f }); return [f, held.lens.mount.set_aperture, held.lens.mount.set_focal_mm, held.lens.aperture]; });
  ok(heldSeen.every(([f, set, at, n]) => set === w28 && at === 28 && n === Math.max(w28, P60.wide[stepOf(P60, f)])),
    `F${w28} asked at 28 mm stays "F${w28} at 28 mm" at 42, 60, 12 and 35 mm, the aperture in use following: ${J(heldSeen)}`);
  const mounted = SC.applySceneChange(SC.mountLens(SC.defaultScene(), P60), { focal_mm: 12 });
  ok(mounted.lens.mount.set_aperture === P60.wide[stepOf(P60, 25)] && mounted.lens.mount.set_focal_mm === 25 && mounted.lens.aperture === mounted.lens.mount.set_aperture,
    `a lens mounted at 25 mm takes the scene's f/2.8 as asked there, its widest, and keeps it at 12 mm: ${J(mounted.lens.mount)}`);
  // (a lens change in the page, its scene carried and what the panel shows: test/test_lenspage.mjs)
  const free = SC.applySceneChange(SC.mountLens(SC.defaultScene(), null), { focal_mm: 150, aperture: 1.4 });
  ok(free.lens.mount === null && free.lens.focal_mm === 150 && free.lens.aperture === 1.4, `no mount: the focal length and aperture stay free: ${J(free.lens)}`);
  // S-LENSMCU as the 12-50
  const mcu = new LensMcu(L50), n = L50.zoom.length;
  const f = (cls, code, p1, p2) => mcu.frame({ cls, code, p1, p2, tx: new Uint8Array(0), mode: 0, count: 0, dma: false });
  const u16 = (b, i) => b[i] | b[i + 1] << 8;
  const ch = f(0xc3, 0xf0, 0, 1), col = (k) => Array.from({ length: n }, (_, i) => u16(ch, 66 + 2 * (k * n + i)));
  ok(J(col(0)) === J(L50.zoom) && J(col(1)) === J(wide50) && col(2).every((v) => v === 2283) && J(col(3)) === J(wide50),
    `S-LENSMCU's characteristics: the 12-50's steps and each step's apertures: ${J([col(0), col(1), col(2), col(3)])}`);
  mcu.setFocal(50);
  const st = f(0xc1, 0x80, 0, 6);
  ok(st[4] === n - 1 && u16(st, 8) === 1360, `S-LENSMCU's state at 50 mm: the last step and F6.3 wide open: ${[...st.subarray(0, 10)]}`);
  return { checks, bad };
}

// lens: 'stand-in' (S-LENS, at once at the new zoom step) or 'native' (its zoom ring turns in lab time, and the player
// plans again once the lens has reported: play.mjs lens_moved, zoom_tick)
async function run(focals, lens) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder, lens });
  const r = { steps: [] };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) { s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); s.zoom_tick(); } };
    const u16 = (a) => { const v = lab.sim.read(a, 2); return v[0] | v[1] << 8; };
    idle(3000);
    r.slens = pl.stand_ins_in_use().includes('S-LENS');
    r.lens = s.lens_model.key;
    // the record's L_ID and L_NAME, in lens 0's record as the driver's own getter answers it (E118's 0x5012eefb, in a0,
    // test_lensflags.mjs): the character commit copies the block from its +4 to 64 bytes below the zoom table (E143's
    // +1100 under its table's +1164, test_lens.mjs; the build's table: src/fw/facts.mjs lensZoomTable)
    const { fact } = await import('../src/fw/model.mjs');
    const { LENS_ZOOM_TABLE_E143 } = await import('../src/fw/facts.mjs');
    const rec = lab.call(RECORD_GETTER, { d0: 0 }, null, null, 200000).a0 >>> 0, at = rec + fact('lens_record.zoom_table', LENS_ZOOM_TABLE_E143) - 64;
    r.record = rec;
    if (rec) {
      r.id = [...lab.sim.read(at, 6)];
      const nm = lab.sim.read(at + 6, 32);
      r.name = String.fromCharCode(...nm.subarray(0, nm.indexOf(0) < 0 ? 32 : nm.indexOf(0)));
    }
    pl.run_input({ type: 'scene', change: { liveview: true, ev: 7 } });
    for (const focal_mm of focals) {
      pl.run_input({ type: 'scene', change: { focal_mm } });
      let p = s.camapp.expose();                             // S-EXPOSE after the input (Player._apply)
      idle(300);
      if (lens === 'native') p = s.camapp.plan;
      r.steps.push({ focal_mm, step: lens === 'native' ? s.lens.mcu.zoom : s.camapp.zoom, range: AP_RANGE.map(u16), av: p?.av ?? null, sv: p?.sv ?? null, focal: s.camapp.lens_focal() });
    }
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function lensmodelSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E118') return { checks: 1, bad: [`${MODEL}: the table is E118's (run with OM_EMU_MODEL=E118)`], notes };
  for (const lens of ['stand-in', 'native']) {
    const at = `${MODEL} (${lens})`;
    process.env.OM_EMU_LENS_MODEL = 'olympus-12-50-3.5-6.3';
    const r = await run([12, 25, 50, 12], lens);
    process.env.OM_EMU_LENS_MODEL = 'olympus-45-1.8';
    const p = await run([25], lens);
    process.env.OM_EMU_LENS_MODEL = 'olympus-12-40-2.8';
    const c = await run([50], lens);
    delete process.env.OM_EMU_LENS_MODEL;
    ok(!r.error && r.slens === (lens === 'stand-in') && r.lens === 'olympus-12-50-3.5-6.3' && r.steps.length === 4, `${at}: the 12-50 is mounted and S-EXPOSE plans the live view: ${r.error ?? J(r)}`);
    ok(J(r.id) === J([0, 0, 0x10, 0x10, 0, 0]) && r.name === 'OLYMPUS M.12-50mm F3.5-6.3', `${at}: the record holds the 12-50's ID and name: ${J([r.id, r.name])}`);
    const want = [[0, 925], [5, 1203], [10, 1360], [0, 925]];
    r.steps.forEach((x, i) => {
      ok(x.step === want[i][0] && J(x.range) === J([want[i][1], 2283]) && x.focal === [12, 25, 50, 12][i],
        `${at}, ${x.focal_mm} mm: the step ${want[i][0]} and its apertures ${want[i][1]} / 2283 derived, its focal length captured: ${J(x)}`);
      ok(x.av !== null && x.av >= want[i][1], `${at}, ${x.focal_mm} mm: the plan opens no wider than the step's ${want[i][1]}: Av ${x.av}`);
    });
    ok(r.steps[2]?.av === 1360, `${at}, 50 mm at EV 7: the plan is the lens wide open, F6.3 (Av 1360): ${J(r.steps[2])}`);
    ok(r.steps[3]?.av === r.steps[0]?.av && r.steps[3]?.sv === r.steps[0]?.sv, `${at}: back at 12 mm the plan is as at the start: ${J([r.steps[0], r.steps[3]])}`);
    ok(!p.error && p.slens === (lens === 'stand-in') && J(p.id) === J([0, 0, 0x11, 0x10, 0, 0]) && p.name === 'OLYMPUS M.45mm F1.8' && p.steps[0]?.step === 0
      && J(p.steps[0]?.range) === J([434, 2283]) && p.steps[0]?.focal === 45 && p.steps[0].av >= 434,
    `${at}, a prime: the 45mm F1.8 mounted with one zoom step, F1.8 (434) derived, 45 mm whatever the scene: ${p.error ?? J(p)}`);
    ok(!c.error && c.lens === 'olympus-12-40-2.8' && c.steps[0]?.focal === 40 && J(c.steps[0]?.range) === J([761, 2283]) && c.steps[0].av < 800,
      `${at}, the control: the 12-40 at 50 mm keeps its tele end of 40 mm, F2.8 derived and the plan near F2.8: ${c.error ?? J(c)}`);
    notes.push(`${at}: ${J(r)}`, `${at}, prime: ${J(p)}`, `${at}, control: ${J(c)}`);
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await lensmodelUnits();
    console.log(`the lens models, S-SCENE's mount and S-LENSMCU's apertures: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await lensmodelSession();
    console.log(`the 12-50 in E118's exposure plan, S-LENS and the native lens: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
