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
//                       answers for the Svs 1536, 1706 and 2048 are 200, 320 and 800, and which rounds an Sv off its
//                       46 steps to the nearest one, 4.3.68), its GainControl the ISO against the base speed's, and
//                       its FNumber not the template's 0/10; the
//                       second picture after S-SCENE's EV 6 (darker; the scene's change through the Player's apply,
//                       which replans) has another Sv and Av, and its ISO and FNumber follow (the control that
//                       they are the record's and not constants). The third picture is the
//                       FNumber's control: TAKE_MAIN's lens fill returns at its entry (not run), and the file's
//                       FNumber is the template's 0/10 and the lens flag's bit 12 clear.
//                       Also (docs/hle-gaps/4.3.md 4.3.58) each file's ExifImageWidth and ExifImageHeight (0xa002,
//                       0xa003) are the primary's destination record's geometry as Jpeg_Result's tail reads it (not 0)
//                       and its IFD1 ThumbnailLength (0x202) the thumbnail record's length S-JPEGENC supplied (not 0),
//                       the bytes at ThumbnailOffset a JPEG of the thumbnail record's size; the third picture is also
//                       their control: a test hook at the tail's first instruction (rec.jpeg_tail().resume) sets the
//                       primary record's width to WIDTH_CONTROL and the thumbnail record's length to 0, and the file's
//                       ExifImageWidth and ThumbnailLength follow (the tags are the firmware's writes from the records).
//   node emu/test/test_exifsrc.mjs [--session]     (OM_EMU_MODEL=E143 | E146 | E147)
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const h8 = (v) => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;
// the record's Sv (takepic's copy of TAKE's context's Sv) and lens flag, E146's and E147's TAKE fields 348 bytes lower
// (D, docs/hle-gaps/4.3a.md 4.3.13; as test_takefills.mjs reads them); the setting the strobe decision answers Sv from
// without a flash mode, and the property log of the strobe module's read of a row without its pointer (0x501c2227)
const SV = { E143: 38174, E146: 37826, E147: 37826 }, LENS_FLAG = { E143: 37982, E146: 37634, E147: 37634 }, LENS_BIT = 0x1000;
const SV_SETTING = 50522, PROP_LOG = 0x24000615, DARK_EV = 6;
const ISO_TAG = 0x8827, SOS_TAG = 0x8831, FNUMBER_TAG = 0x829D;
const GAIN_TAG = 0xA407;
// REC_IMAGE's ISO converter (docs/hle-gaps/4.3.md 4.3.68; D): its word table's 46 ISOs, a third of a stop apart from Sv
// 768 on, and its index function's limits: step 0 up to Sv 810, each next limit 85, 85, 86 higher (E143's halfwords
// 0x606efb24), an Sv on a limit still the lower step, past the last limit the last step
// computed here: each ISO is twice the one a stop below, 128 and 1280 rounded to 125 and 1250
const ISO_STEPS = [25, 30, 40, 50, 64, 80];
while (ISO_STEPS.length < 46) { const v = 2 * ISO_STEPS.at(-3); ISO_STEPS.push(v === 128 ? 125 : v === 1280 ? 1250 : v); }
const ISO_SV0 = 768, ISO_LIMIT0 = 810, ISO_LIMIT_STEPS = [85, 85, 86], BASE_SV = 1536;
// ExifImageWidth, ExifImageHeight, IFD1's ThumbnailOffset and ThumbnailLength; the control's width
const WIDTH_TAG = 0xA002, HEIGHT_TAG = 0xA003, THUMB_AT_TAG = 0x201, THUMB_LEN_TAG = 0x202, WIDTH_CONTROL = 4000;

export async function exifSourcesSession() {
  const t = tester(), { ok } = t;
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { FatVolume, mbrPartition } = await import('../refs/fat.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const { runtime } = await import('../src/lab/hle.mjs');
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
    const fileOf = (k) => {
      const img = s.camapp.images[k], name = img?.file?.path?.split('\\').slice(1).join('/');
      const v = vol(), e = name ? v.find(name) : null;
      return e ? v.data(e) : null;
    };
    const exifOf = (k) => { const b = fileOf(k); return b ? readExif(b) : null; };
    // the file's ExifImageWidth / Height and its thumbnail against S-JPEGENC's results for the picture (the records
    // Jpeg_Result read: rec.images' results), the thumbnail's bytes at ThumbnailOffset from the TIFF header (the
    // file's first segment its Exif APP1: the header at 12) decoded
    const sizes = (k, want) => {
      const b = fileOf(k), x = b ? readExif(b) : null, res = rec.images.at(-1)?.results ?? [], [r] = res;
      const w = x?.exif?.get(WIDTH_TAG), h = x?.exif?.get(HEIGHT_TAG), at = x?.ifd1?.get(THUMB_AT_TAG), n = x?.ifd1?.get(THUMB_LEN_TAG);
      let thumb = null;
      if (b && b[2] === 0xff && b[3] === 0xe1 && at && n) { try { const d = decodeJpeg(b.subarray(12 + at, 12 + at + n)); thumb = [d.width, d.height, d.bytes]; } catch (e) { thumb = String(e.message); } }
      notes.push(`picture ${k + 1}: ExifImageWidth x Height ${w} x ${h}, ThumbnailLength ${n} (${JSON.stringify(thumb)})`);
      const W = want?.w ?? r?.prim.w, N = want?.n ?? r?.thumb.len;
      ok(res.length === 1 && r.prim.w && r.prim.h && w === W && h === r.prim.h && n === N && (N === 0 || (r.thumb.len && JSON.stringify(thumb) === JSON.stringify([r.thumb.w, r.thumb.h, n]))),
        `picture ${k + 1}: the file's ExifImageWidth ${w} x ExifImageHeight ${h} and ThumbnailLength ${n} (the bytes at ${at}: ${JSON.stringify(thumb)}) are the records' (S-JPEGENC's results ${JSON.stringify(res)}${want ? `, the control's width ${W} and length ${N}` : ''})`);
    };
    // the APEX speed of an Sv (in 1/256 EV), 3.125 x 2^(Sv / 256), which the file's nominal ISO is within a sixth of a
    // stop of, and exactly the answer of REC_IMAGE's converter (d0 the Sv; D docs/hle-gaps/4.3a.md 4.3.3, 4.3.md 4.3.56), at
    // the place src/fw/facts.mjs recImage reads on each body (E143 0x50590ca6, E146 0x50571b2b, E147 0x50581f24); its
    // answers at three Svs pin that the place is the converter (X: 1536 200, 1706 320, 2048 800 on the three), so a
    // wrong place cannot pass by answering the file's value for one Sv
    const apex = (sv) => 3.125 * 2 ** (sv / 256), near = (v, sv) => v > 0 && Math.abs(Math.log2(v / apex(sv))) <= 1 / 6;
    const conv = (sv) => lab.call(rec.image.iso, { d0: sv, d1: 0, a0: 0 }, null, null, 2000000).d0;
    const known = [[1536, 200], [1706, 320], [2048, 800]], answers = known.map(([sv]) => conv(sv));
    ok(Number.isInteger(rec.image?.iso) && known.every(([, iso], k) => answers[k] === iso),
      `REC_IMAGE's ISO converter ${h8(rec.image?.iso)} (fact rec_image iso): ${known.map(([sv], k) => `Sv ${sv} ${answers[k]}`).join(', ')} (want ${known.map(([sv, iso]) => `${sv} ${iso}`).join(', ')})`);
    // the converter off its steps: at each limit, one past it, at each step's own Sv, and far below and past the table
    const limits = [ISO_LIMIT0], own = (k) => ISO_SV0 + 256 * k / 3, last = ISO_STEPS.length - 1;
    for (let k = 1; k < last; k++) limits.push(limits[k - 1] + ISO_LIMIT_STEPS[(k - 1) % 3]);
    const asks = [[-32768, 0], [0, 0], [32767, last], ...limits.flatMap((v, k) => [[v, k], [v + 1, k + 1]]), ...ISO_STEPS.map((_, k) => [Math.round(own(k)), k])];
    const off = asks.map(([sv, k]) => [sv, conv(sv), ISO_STEPS[k]]).filter(([, got, want]) => got !== want);
    ok(!off.length, `the ISO converter over its ${ISO_STEPS.length} steps, ${asks.length} calls: ${off.length} wrong ([Sv, answer, want] ${JSON.stringify(off.slice(0, 6))})`);
    // to the nearest step: every limit within 2/256 EV of the middle of its two steps; the control: rounding down (the
    // step at or below the Sv) is wrong one past every limit
    const middle = Math.max(...limits.map((v, k) => Math.abs(v - (own(k) + own(k + 1)) / 2)));
    const down = limits.filter((v) => conv(v + 1) === ISO_STEPS.findLast((_, k) => own(k) <= v + 1)).length;
    ok(middle < 2 && down === 0, `an Sv off the steps goes to the nearest: the limits within ${middle.toFixed(2)} of the middle, ${down} of the ${limits.length} answers one past a limit are the step below`);
    const pics = [];
    for (const [k, pre] of [[0, null], [1, { type: 'scene', change: { ev: DARK_EV }, t_wall: pl.wall(), seq: 1 }]]) {
      if (pre) { pl.apply(pre); if (pl.error) throw pl.error; run({ type: 'token', token: 'WAIT:300' }); }
      const r0 = { ...runs }, e0 = props(PROP_LOG);
      shoot();
      const x = exifOf(k), got = seen[k], want = setting(SV_SETTING);
      sizes(k, null);
      const p = { sv: got?.sv, plan: want, iso: x?.exif?.get(ISO_TAG), sos: x?.exif?.get(SOS_TAG), f: JSON.stringify(x?.exif?.get(FNUMBER_TAG)) };
      pics.push(p);
      notes.push(`picture ${k + 1}: Sv ${p.sv} (setting ${SV_SETTING} ${want}), ISO ${p.iso}, FNumber ${p.f}`);
      ok(seen.length === k + 1 && runs.lens - r0.lens === 1 && runs.strobe - r0.strobe === 1 && rec.take_fill_runs === 0 && props(PROP_LOG) === e0,
        `picture ${k + 1}: TAKE_MAIN's lens fill ${h8(P.lens)} and StlRdy1's strobe request ${h8(S.request)} natively once each (${runs.lens - r0.lens}, ${runs.strobe - r0.strobe}), H-TAKEFILLS never (${rec.take_fill_runs}), the EXIF set once (${seen.length}), no ${h8(PROP_LOG)} (${props(PROP_LOG) - e0})`);
      ok(got && got.status === 0 && got.sv !== 0 && got.sv === want && (got.flag & LENS_BIT) !== 0,
        `picture ${k + 1}: the strobe decision's status +${S.status} ${got?.status}, the record's Sv +${SV[MODEL]} ${got?.sv} the plan's setting ${SV_SETTING} ${want}, the lens flag +${LENS_FLAG[MODEL]} ${h8(got?.flag ?? 0)} (bit 12 the lens step's)`);
      const c = conv(got?.sv ?? 0), base = conv(BASE_SV), gain = c <= base ? 0 : c <= 2 * base ? 1 : 2, tag = x?.exif?.get(GAIN_TAG);
      ok(tag === gain, `picture ${k + 1}: the file's GainControl ${tag}, the ISO ${c} against the base speed's ${base}: ${gain} (0 up to it, 1 up to twice it, 2 past that)`);
      ok(x && near(p.iso, got?.sv ?? 0) && p.iso === c && p.sos === p.iso && p.f !== '[0,10]' && p.f !== undefined,
        `picture ${k + 1}: the file's ISO ${p.iso} and StandardOutputSensitivity ${p.sos} are the record's Sv ${got?.sv} (APEX ${apex(got?.sv ?? 0).toFixed(1)}, the converter's ${c}), its FNumber ${p.f} not the template's [0,10]`);
    }
    ok(pics[1].sv !== pics[0].sv && pics[1].iso !== pics[0].iso && pics[1].f !== pics[0].f,
      `the control: at S-SCENE's EV ${DARK_EV} the plan's Sv ${pics[1].sv} is not the first picture's ${pics[0].sv}, and the file's ISO follows (${pics[0].iso}, then ${pics[1].iso}), as its FNumber the plan's Av (${pics[0].f}, then ${pics[1].f})`);
    // the FNumber's control: TAKE_MAIN's lens fill not run on the third picture
    let skips = 0;
    lab.hook(P.lens, (h, r) => { skips += 1; h.finish(r, {}); }, 'test: the lens fill not run');
    // the sizes' control: the records changed where Jpeg_Result's tail starts reading them (the packet at its frame
    // slot, the records by the rule's offsets, as S-JPEGENC finds them)
    const T = rec.jpeg_tail(), M = rec.R.jpeg.image, E = rec.image.encode;
    let altered = 0;
    lab.observe(T.resume, (l, r) => {
      const pk = sim.u32(r.sp + T.packet) >>> 0, img = M.record ? sim.u32(pk + M.record.at) >>> 0 : pk;
      const recs = (sim.u32(img + E.id) + T.ctx + T.base) >>> 0, at = (k) => (recs + T.size * sim.read(img + k, 1)[0]) >>> 0;
      sim.write(at(T.prim) + T.w, Uint8Array.of(WIDTH_CONTROL & 0xff, WIDTH_CONTROL >> 8));
      sim.write(at(T.thumb) + T.len, new Uint8Array(4));
      altered += 1;
    }, 'test: the records changed at the tail');
    shoot();
    lab.hooks.delete(runtime(T.resume));
    ok(altered === 1, `the sizes' control: the tail's start ${h8(T.resume)} reached once (${altered})`);
    sizes(2, { w: WIDTH_CONTROL, n: 0 });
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
