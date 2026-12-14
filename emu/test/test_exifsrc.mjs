// The EXIF FNumber and ISO from their sources on TAKE's native route (docs/hle-gaps/4.3.md 4.3.48): the Player's
// default session (TAKE_MAIN's still states natively, take_still; E143, E146 and E147), where neither H-TAKEFILLS nor
// S-EXIFPRM writes the shot's record and TAKE_MAIN makes its own fills.
//   exifSourcesSession  (firmware; the body of OM_EMU_MODEL: E143 by default, E146, E147) one session, S-SCENE's live
//                       view, three pictures, each file read back with refs/exif.mjs. Checks: the route is the native
//                       still states' (take.still), H-STBPROP ran at the play bring-up and is listed, the strobe
//                       module's property table has every row's pointer and no 0x24000615 was logged at the start;
//                       for the first two pictures TAKE_MAIN's own lens fill and StlRdy1's strobe request ran once
//                       each (observed at their entries; the lab's H-TAKEFILLS never: rec.take_fill_runs 0) with no
//                       0x24000615, the strobe decision's status 0, the record's Sv the plan's setting 50522 at the
//                       picture, the lens flag's bit 12 set; the file's ISO and StandardOutputSensitivity the
//                       conversion of that Sv (within a sixth of a stop of its APEX speed 3.125 x 2^(Sv / 256), and
//                       exactly REC_IMAGE's converter's answer, at the place the rule reads, fact rec_image iso, whose
//                       answers for the Svs 1536, 1706 and 2048 are 200, 320 and 800), and its FNumber not the
//                       template's 0/10; the
//                       second picture after S-SCENE's EV 6 (darker; the scene's change through the Player's apply,
//                       which replans) has another Sv and Av, and its ISO and FNumber follow (the control that
//                       they are the record's and not constants). The third picture is the
//                       FNumber's control: TAKE_MAIN's lens fill returns at its entry (not run), and the file's
//                       FNumber is the template's 0/10 and the lens flag's bit 12 clear.
//   node emu/test/test_exifsrc.mjs [--session]     (OM_EMU_MODEL=E143 | E146 | E147)
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;
// the record's Sv (takepic's copy of TAKE's context's Sv) and lens flag, E146's and E147's TAKE fields 348 bytes lower
// (D, docs/hle-gaps/4.3.md 4.3.13; as test_takefills.mjs reads them); the setting the strobe decision answers Sv from
// without a flash mode, and the property log of the strobe module's read of a row without its pointer (0x501c2227)
const SV = { E143: 38174, E146: 37826, E147: 37826 }, LENS_FLAG = { E143: 37982, E146: 37634, E147: 37634 }, LENS_BIT = 0x1000;
const SV_SETTING = 50522, PROP_LOG = 0x24000615, DARK_EV = 6;
const ISO_TAG = 0x8827, SOS_TAG = 0x8831, FNUMBER_TAG = 0x829D;

export async function exifSourcesSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { FatVolume, mbrPartition } = await import('../refs/fat.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  t.model = MODEL;
  const notes = [];
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, rec = s.storage?.rec, F = rec?.fills, take = s.camapp?.take;
    ok(!!take?.still && !!F && rec.exif_set(), `${MODEL}: the default session runs TAKE_MAIN's still states (take.still ${!!take?.still}) on a body whose rule reads TAKE's fills (fact take_fills ${!!F}) and the EXIF set`);
    if (!take?.still || !F) return t;
    const S = F.strobe, P = F.pic, u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    const props = (code) => lab.kernel.errors.filter(([c]) => c === code).length;
    const empty = Array.from({ length: S.props.count }, (_, k) => k).filter((k) => !sim.u32(S.props.table + 8 * k + 4));
    ok(s.stb_props && take.stb_props && rec.stb_props && !empty.length && pl.stand_ins_in_use().includes('H-STBPROP') && props(PROP_LOG) === 0,
      `H-STBPROP at the play bring-up: run (${JSON.stringify(s.stb_props)}; TAKE's strobe bring-up saw it: ${take.stb_props}), the table ${h8(S.props.table)}'s ${S.props.count} rows each with a pointer (${empty.length} without), listed, no ${h8(PROP_LOG)} at the start (${props(PROP_LOG)})`);
    const run = (inp) => { pl.run_input(inp); if (pl.error) throw pl.error; };
    // the shot, then an S1 so the application frees it (S-TAKEPIC's route, as test_storage.mjs)
    const shoot = () => { for (const inp of [{ type: 'key', id: 's1', action: 'down' }, { type: 'key', id: 's2', action: 'down' }, { type: 'token', token: 'WAIT:700' },
      { type: 'key', id: 's2', action: 'up' }, { type: 'key', id: 's1', action: 'up' }, { type: 'token', token: 'WAIT:300' },
      { type: 'key', id: 's1', action: 'down' }, { type: 'token', token: 'WAIT:300' }, { type: 'key', id: 's1', action: 'up' }]) run(inp); };
    const setting = (id) => lab.call(rec.image.settings, { d0: id, d1: 0, a0: 0 }, null, null, 2000000).d0 & 0xFFFF;
    // the native runs, seen at their entries; the record seen at the EXIF set's entry (TAKE_MAIN's third fill)
    const runs = { lens: 0, strobe: 0 }, seen = [];
    lab.observe(P.lens, () => { runs.lens += 1; }, 'test: the lens fill');
    lab.observe(S.request, () => { runs.strobe += 1; }, 'test: the strobe request');
    lab.observe(rec.R.exif.set, (l, r) => { const a = r.a0 >>> 0; seen.push({ sv: u16(a + SV[MODEL]), flag: u16(a + LENS_FLAG[MODEL]), status: u16(F.context + S.status) }); }, 'test: the EXIF set');
    run({ type: 'scene', change: { liveview: true } });
    run({ type: 'token', token: 'WAIT:300' });
    const vol = () => new FatVolume((lba, n) => card.read(lba, n), mbrPartition(card.read(0, 1)).start);
    const exifOf = (k) => {
      const img = s.camapp.images[k], name = img?.file?.path?.split('\\').slice(1).join('/');
      const v = vol(), e = name ? v.find(name) : null;
      return e ? readExif(v.data(e)) : null;
    };
    // the APEX speed of an Sv (in 1/256 EV), 3.125 x 2^(Sv / 256), which the file's nominal ISO is within a sixth of a
    // stop of, and exactly the answer of REC_IMAGE's converter (d0 the Sv; D docs/hle-gaps/4.3.md 4.3.3, 4.3.56), at
    // the place src/fw/facts.mjs recImage reads on each body (E143 0x50590ca6, E146 0x50571b2b, E147 0x50581f24); its
    // answers at three Svs pin that the place is the converter (X: 1536 200, 1706 320, 2048 800 on the three), so a
    // wrong place cannot pass by answering the file's value for one Sv
    const apex = (sv) => 3.125 * 2 ** (sv / 256), near = (v, sv) => v > 0 && Math.abs(Math.log2(v / apex(sv))) <= 1 / 6;
    const conv = (sv) => lab.call(rec.image.iso, { d0: sv, d1: 0, a0: 0 }, null, null, 2000000).d0;
    const known = [[1536, 200], [1706, 320], [2048, 800]], answers = known.map(([sv]) => conv(sv));
    ok(Number.isInteger(rec.image?.iso) && known.every(([, iso], k) => answers[k] === iso),
      `REC_IMAGE's ISO converter ${h8(rec.image?.iso)} (fact rec_image iso): ${known.map(([sv], k) => `Sv ${sv} ${answers[k]}`).join(', ')} (want ${known.map(([sv, iso]) => `${sv} ${iso}`).join(', ')})`);
    const pics = [];
    for (const [k, pre] of [[0, null], [1, { type: 'scene', change: { ev: DARK_EV }, t_wall: pl.wall(), seq: 1 }]]) {
      if (pre) { pl.apply(pre); if (pl.error) throw pl.error; run({ type: 'token', token: 'WAIT:300' }); }
      const r0 = { ...runs }, e0 = props(PROP_LOG);
      shoot();
      const x = exifOf(k), got = seen[k], want = setting(SV_SETTING);
      const p = { sv: got?.sv, plan: want, iso: x?.exif?.get(ISO_TAG), sos: x?.exif?.get(SOS_TAG), f: JSON.stringify(x?.exif?.get(FNUMBER_TAG)) };
      pics.push(p);
      notes.push(`picture ${k + 1}: Sv ${p.sv} (setting ${SV_SETTING} ${want}), ISO ${p.iso}, FNumber ${p.f}`);
      ok(seen.length === k + 1 && runs.lens - r0.lens === 1 && runs.strobe - r0.strobe === 1 && rec.take_fill_runs === 0 && props(PROP_LOG) === e0,
        `picture ${k + 1}: TAKE_MAIN's lens fill ${h8(P.lens)} and StlRdy1's strobe request ${h8(S.request)} natively once each (${runs.lens - r0.lens}, ${runs.strobe - r0.strobe}), H-TAKEFILLS never (${rec.take_fill_runs}), the EXIF set once (${seen.length}), no ${h8(PROP_LOG)} (${props(PROP_LOG) - e0})`);
      ok(got && got.status === 0 && got.sv !== 0 && got.sv === want && (got.flag & LENS_BIT) !== 0,
        `picture ${k + 1}: the strobe decision's status +${S.status} ${got?.status}, the record's Sv +${SV[MODEL]} ${got?.sv} the plan's setting ${SV_SETTING} ${want}, the lens flag +${LENS_FLAG[MODEL]} ${h8(got?.flag ?? 0)} (bit 12 the lens step's)`);
      const c = conv(got?.sv ?? 0);
      ok(x && near(p.iso, got?.sv ?? 0) && p.iso === c && p.sos === p.iso && p.f !== '[0,10]' && p.f !== undefined,
        `picture ${k + 1}: the file's ISO ${p.iso} and StandardOutputSensitivity ${p.sos} are the record's Sv ${got?.sv} (APEX ${apex(got?.sv ?? 0).toFixed(1)}, the converter's ${c}), its FNumber ${p.f} not the template's [0,10]`);
    }
    ok(pics[1].sv !== pics[0].sv && pics[1].iso !== pics[0].iso && pics[1].f !== pics[0].f,
      `the control: at S-SCENE's EV ${DARK_EV} the plan's Sv ${pics[1].sv} is not the first picture's ${pics[0].sv}, and the file's ISO follows (${pics[0].iso}, then ${pics[1].iso}), as its FNumber the plan's Av (${pics[0].f}, then ${pics[1].f})`);
    // the FNumber's control: TAKE_MAIN's lens fill not run on the third picture
    let skips = 0;
    lab.hook(P.lens, (h, r) => { skips += 1; h.finish(r, {}); }, 'test: the lens fill not run');
    shoot();
    const x3 = exifOf(2), f3 = JSON.stringify(x3?.exif?.get(FNUMBER_TAG));
    notes.push(`picture 3 (no lens fill): FNumber ${f3}`);
    ok(skips === 1 && seen.length === 3 && x3 && f3 === '[0,10]' && (seen[2].flag & LENS_BIT) === 0,
      `the control: without TAKE_MAIN's lens fill (${skips} skipped) the third file's FNumber is the template's: ${f3} (want [0,10]), the lens flag ${h8(seen[2]?.flag ?? 0)} without bit 12`);
  } catch (e) {
    ok(false, `the session stopped: ${String(e?.message ?? e).slice(0, 600)}`);
  } finally {
    try { pl.close_session(); } catch { /* closed */ }
  }
  t.note = notes.join('; ');
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const s = await exifSourcesSession();
  console.log(`EXIF FNumber and ISO from their sources (${s.model}): ${s.checks - s.bad.length}/${s.checks}`);
  if (s.note) console.log('  ', s.note);
  s.bad.forEach((x) => console.log('  ', x));
  process.exit(s.bad.length ? 1 : 0);
}
