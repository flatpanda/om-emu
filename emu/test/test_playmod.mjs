// The play module natively under control camapp 3 on the body of OM_EMU_MODEL (E143, E146, E147; the Player's
// camapp_play_native, src/lab/playmod.mjs; docs/hle-gaps/4.8.md 4.8.11, 4.8.13, 4.8.18):
//   playBodySession  the session of test_c3take.mjs stillSession up to one full shot, with the play opt-in: H-PLAYSTART
//                    starts the six PLAY tasks the body's rule reads (src/fw/facts.mjs playTasks), each waiting on its
//                    queue afterwards; the shot's picture is on the card; PLAY shows the single-frame view
//                    (ID_ST_DISP_SIMPLE): the play module loads the file and asks the image library for one view
//                    decode, which runs on the pipeline block's model (S-IMGPIPE) with no pre-reduction: the
//                    library's own scale ratios at its prefilter's call are the lab's, the run reads
//                    the file from SOI and writes the request's destination, whose bytes are the test's own
//                    computation from the independent decoder's samples (test_imgpipe.mjs expectedView, the prefilter
//                    taps of the library's row for 1620 to 900), and IMG1 shows that bank one pixel per pixel. INFO's
//                    detail view (474 x 316) takes the library's pre-reduction (ratios 3504 and 3507, codes 1 and 1),
//                    which runs on the model through its reduction unit (docs/hle-gaps/4.1.md 4.1.45): 810 x 540, then
//                    474 x 316 into the second bank 62 rows down and 24 pixels on (A-IMGPIPE-9, 4.1.51), its bytes
//                    the test's own computation (A-IMGPIPE-8), the row's first 24 pixels the fill's as those past it,
//                    and IMG1 at the bank's start fits the frame the imgpro unit's fill cleared around it (the IMG edge
//                    guard's decoded_fit); A-IMGPIPE-8 is in use, S-PLAYDEC is not.
//                    The same on E146 and E147, whose request the body's own layout gives (playDecode) and whose play
//                    buffer 0xbc857f00 lies in the E143 family's 512 MiB of bus DRAM since 2026-11-23 (src/fw/facts.mjs
//                    mmDramSize; docs/hle-gaps/4.8.md 4.8.18, 4.8.22). With --dram 384 (the DRAM before) PLAY gets
//                    as far as the decode's go there and the go is refused at its stream, whose address no backed
//                    range of om1.bus holds: the test then pins that stop (a control). The GUI stays in the view
//                    on all three (E146 and E147 with the calibration word's read answered, A-HDMICAL, where the
//                    session started with the USB cable in; 4.8.26; with no cable, their default since 4.7.23, the
//                    boot does not read it)
//   evfPlaySession   the same shot and PLAY on the EVF (docs/hle-gaps/4.1.md 4.1.44, 4.1.49): the request asks the
//                    panel's frame width at 3:2 (1600 x 1066 of 1600 x 1200 on E143 and E146, 1024 x 682 of 1024 x 768
//                    on E147) with the view's offsets the builder's rule gives (playDecode's dest x and y: x 0, y the
//                    frame's half height less the view's, 67 and 43 rows), and the run writes the view at the
//                    destination plus y rows of the pitch, as the library's unit address is (the TFT's 900 x 600 has y
//                    0 and writes at the destination itself: playBodySession, the control); the library's prefilter
//                    row for the ratio (the threshold table's) is the identity (128, 0, 0) at E143's and E146's 1036
//                    and 1037, so the packing does not call A bit 8's writer and the run has no taps, and the row of
//                    1663 (80, 31, -7) at E147's 1620 and 1622, whose run has those taps; IMG1 shows the fill's frame
//   playPartsSession  PLAY and INFO of a file above 0x40000 bytes, its stream given in two parts (4.1.51; below)
//   node emu/test/test_playmod.mjs [--dram 384] [--large] [--parts]    (OM_EMU_MODEL=E146 / E147 for the other bodies; with
//                    --dram, the TFT's session alone; --large: playLargeSession below, E143, alone; --parts: playPartsSession, alone)
import { fileURLToPath } from 'node:url';

// the single-frame view by its state name (the GUI's codes differ: E143 0x0508, E146 and E147 0x0105, X)
const GUI_SHOOTING = '0x0108', DISP_SIMPLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', WAI = 4;
// the picture's size and the view's, the library's prefilter taps [centre, next, outer] for 1620 to 900 (test_camapp.mjs
// playDecodeSession, X on E143) and its ratios, .10 fixed, at its prefilter's call (E143 0x504782ac, the port's place)
const PICTURE = [1620, 1080], VIEW = [900, 600], TAPS = [68, 34, -4], RATIO = [1844, 1844], PREFILTER_CALL = 0x504782AC;
const STAND_INS = ['H-PLAYSTART', 'S-IMGPIPE', 'A-IMGPIPE-1', 'A-IMGPIPE-2', 'A-JPEGDHT-1'];
// INFO's detail view (docs/hle-gaps/4.1.md 4.1.45; X on all three): its size, the library's ratios (a pre-reduction,
// codes 1 and 1), the reduced picture, the prefilter's taps for it, the second bank and the view's row in it (its y
// offset; its x offset 24, docs/hle-gaps/4.1.md 4.1.49), and the TFT's channel
const DETAIL = [474, 316], DETAIL_RATIO = [3504, 3507], REDUCED = [810, 540], DETAIL_TAPS = [74, 33, -6], DETAIL_BANK = 0x9A43E000, DETAIL_ROW = 62, DETAIL_X = 24, TFT = 2;
// the request's source format (the lab's 4:2:2 picture), the view's bank, format and pitch in pixels (X, all three)
const SOURCE_FORMAT = 7170, VIEW_BANK = 0x98D4D800, VIEW_FORMAT = 3074, VIEW_PITCH = 5568;
// E146's and E147's play buffer (X, 2026-11-22; E143's 0xaefce700): with 384 MiB of bus DRAM (0xa0000000..0xb8000000,
// --dram 384) it lies outside every backed range, S-SDCARD's write of the file's second read is skipped (a debugger
// write onto an unbacked part of the CPU window) and S-IMGPIPE refuses the go at its stream
const PLAY_BUFFER_E146 = 0xBC857F00;
// --dram N: the lab's DRAM N MiB (src/fw/board.mjs dram_size, before the session)
const DRAM = process.argv.includes('--dram') ? Number(process.argv[process.argv.indexOf('--dram') + 1]) : null;
const STREAM_STOP = /om1\.imgpipe UNKNOWN write 0x9c2000f4 size 4 value 0x00000005 .*\(the stream's address is not on the bus's memory\)/;

export async function playBodySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { PLAY_TASK_NAMES } = await import('../src/fw/facts.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { expectedView, framesAt1620 } = await import('./test_imgpipe.mjs');
  if (DRAM) (await import('../src/fw/board.mjs')).BOARD.dram_size = DRAM << 20;
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, pm = ca.play_native;
    framesAt1620(s);                                                                // H-TESTFRAME
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); };
    // PLAY pressed for 100 ms of 1000, the GUI's states in 5 ms steps (names, each once, in order)
    const press = (k) => {
      const seen = [], look = () => { const n = s.status().gui_name; if (seen.at(-1) !== n) seen.push(n); };
      key(k, 'down');
      for (let t = 5; t <= 1000; t += 5) { idle(5); if (t === 100) key(k, 'up'); look(); }
      return seen;
    };
    // E146 and E147 (src/fw/facts.mjs hdmiCalib): the calibration word's read answered (A-HDMICAL) where the session
    // started with the USB cable in; the bodies' default has none since docs/hle-gaps/4.7.md 4.7.23, and with no cable
    // the boot does not read the word (the switch 0x0400 at 1, 4.9.md 4.9.1), so A-HDMICAL is not used
    const used = pl.stand_ins_in_use(), calib = MODEL !== 'E143' && s.usb_cable_in();
    ok(pm && STAND_INS.every((x) => used.includes(x)) && used.includes('A-HDMICAL') === calib && !['S-PLAYSEQ', 'S-PLAYCOMP', 'S-PLAYVIEW'].some((x) => used.includes(x)),
      `${MODEL}: the stand-ins ${used.filter((x) => /PLAY|JPEGDHT|IMGPIPE|HDMICAL/.test(x))}`);
    const waiting = pm.tids.map(([t]) => (lab.nk.state(t) & 0xF) === WAI);
    ok(JSON.stringify(pm.tids.map(([, n]) => n)) === JSON.stringify(PLAY_TASK_NAMES) && waiting.every(Boolean),
      `${MODEL}: H-PLAYSTART's tasks ${JSON.stringify(pm.tids)} waiting ${waiting}`);
    // one full shot (S-RELSEQ's picture, test_camapp.mjs playNativeSession)
    idle(2000);
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700);
    key('s2', 'up'); key('s1', 'up'); idle(2000);
    const img = ca.images.at(-1), st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
    const file = img?.file ? vol.data(vol.find(img.file.path.slice(3).replaceAll('\\', '/'))) : null, pic = file ? decodeJpeg(file) : null;
    ok(s.status().gui === GUI_SHOOTING && ca.card_images() === 1 && pic?.width === PICTURE[0] && pic?.height === PICTURE[1],
      `${MODEL}: the shot: ${s.status().gui}, ${ca.card_images()} pictures on the card, decoded ${pic?.width} x ${pic?.height}`);
    // PLAY: the view decoded on the pipeline block's model
    const ratios = [];
    lab.observe(A(PREFILTER_CALL), (l, r) => ratios.push([r.d0 & 0xFFFF, r.d1 & 0xFFFF]), 'test: the library\'s scale ratios');
    let states = [], stop = null;
    try { states = press('play'); } catch (e) { stop = e.message; }
    const dec = pm.decodes[0] ?? {}, run = pm.unit.last() ?? {}, bus = lab.sim.m.devices.bus;
    if (MODEL !== 'E143' && DRAM !== null && DRAM < 512) {
      // E146, E147 with 384 MiB (the control): the decode's go refused at its stream, the play buffer outside om1.bus's
      // backed ranges
      ok(stop !== null && STREAM_STOP.test(stop) && /SS_PLAY_SINGLE\/ID_ST_DRAWING/.test(stop) && pm.decodes.length === 1 && pm.unit.runs === 0
        && dec.from === pm.P.issue.from[1] && dec.width === PICTURE[0] && dec.height === PICTURE[1] && dec.area_width === PICTURE[0] && dec.area_height === PICTURE[1]
        && dec.format === SOURCE_FORMAT && dec.dst === VIEW_BANK && dec.dst_format === VIEW_FORMAT && dec.pitch === VIEW_PITCH && dec.dst_width === VIEW[0] && dec.dst_height === VIEW[1]
        && JSON.stringify(dec.ratio) === JSON.stringify(RATIO) && JSON.stringify(ratios) === JSON.stringify([RATIO]) && dec.src === PLAY_BUFFER_E146 && !bus.span(dec.src, 1),
        `${MODEL}: PLAY stops at the decode's go (${stop?.split('\n').filter((l) => /imgpipe|GUI state/.test(l)).map((l) => l.slice(0, 160)).join(' | ')}); the request ${JSON.stringify(dec)}; the library's ratios ${JSON.stringify(ratios)}; its source on om1.bus ${bus.span(dec.src ?? 0, 1)}`);
      return { checks, bad };
    }
    if (stop !== null) throw new Error(stop);
    ok(MODEL === 'E143' || (dec.src === PLAY_BUFFER_E146 && bus.span(dec.src, file?.length ?? 1)), `${MODEL}: the play buffer ${dec.src?.toString(16)} on om1.bus's DRAM`);
    // the view stays: on E146 and E147 the GUI went on to SS_COMMON/ID_ST_BLACK_SCREEN and SS_COMMON/ID_ST_WARNING
    // until 2026-11-24, the camera application's PC_START_PC_USB_SELECT, which the calibration word's template
    // brought about with the cable in (A-HDMICAL, docs/hle-gaps/4.8.md 4.8.26; with no cable, since 4.7.md 4.7.23, the
    // word is not read)
    const after = [DISP_SIMPLE];
    ok(JSON.stringify(states.slice(states.indexOf(DISP_SIMPLE))) === JSON.stringify(after) && pm.decodes.length === 1 && pm.waits === 1 && pm.unit.runs === 1
      && dec.width === PICTURE[0] && dec.height === PICTURE[1] && dec.dst_width === VIEW[0] && dec.dst_height === VIEW[1]
      && JSON.stringify(dec.ratio) === JSON.stringify(RATIO) && JSON.stringify(ratios) === JSON.stringify([RATIO]),
      `${MODEL}: PLAY shows ${JSON.stringify(states)} (want from the view ${JSON.stringify(after)}); the decode's requests ${JSON.stringify(pm.decodes)} (${pm.waits} waits), ${pm.unit.runs} runs; the library's ratios ${JSON.stringify(ratios)}`);
    ok(file && run.stream === dec.src && run.bytes === file.length && run.width === PICTURE[0] && run.height === PICTURE[1] && run.dst === dec.dst && run.pitch === 2 * dec.pitch
      && run.dst_width === VIEW[0] && run.dst_height === VIEW[1] && JSON.stringify(run.taps) === JSON.stringify([TAPS, TAPS]),
      `${MODEL}: the run decodes the file (${file?.length} bytes) to the request's destination: ${JSON.stringify(run)}`);
    // the view's offsets in the destination (playDecode's dest x and y, docs/hle-gaps/4.1.md 4.1.49): 0 for the TFT's
    // 900 x 600 frame, so the run writes at the request's address; INFO's detail view below has y 62
    ok(dec.dst_x === 0 && dec.dst_y === 0 && run.dst === dec.dst, `${MODEL}: the TFT view's offsets ${dec.dst_x}, ${dec.dst_y}, the run at ${run.dst?.toString(16)}`);
    // the bank's bytes against the test's own computation from the independent decoder's samples
    const row = 2 * VIEW[0], got = new Uint8Array(row * VIEW[1]);
    if (pic && run.dst) for (let y = 0; y < VIEW[1]; y++) bus.read(run.dst + y * run.pitch, got, y * row, row);
    const want = pic ? expectedView(pic, ...VIEW, TAPS).out : new Uint8Array(0);
    let wrong = 0;
    for (let i = 0; i < got.length; i++) if (got[i] !== want[i]) wrong++;
    ok(pic && wrong === 0, `${MODEL}: the bank's ${got.length} bytes are the test's own computation (${wrong} differ)`);
    s.frame();
    const img1 = s.last_planes?.planes?.IMG1 ?? {};
    ok(img1.result === 'drawn' && img1.base === run.dst && img1.stride === run.pitch && img1.w === VIEW[0] && img1.h === VIEW[1],
      `${MODEL}: IMG1 shows the bank one pixel per pixel: ${JSON.stringify(img1)}`);
    // INFO: the detail view through the reduction unit
    let istop = null;
    try { press('info'); } catch (e) { istop = e.message; }
    if (istop !== null) throw new Error(istop);
    const dd = pm.decodes.at(-1) ?? {}, ir = pm.unit.last() ?? {}, idst = DETAIL_BANK + DETAIL_ROW * run.pitch + 2 * DETAIL_X;
    ok(pm.decodes.length === 2 && pm.unit.runs === 2 && dd.dst_width === DETAIL[0] && dd.dst_height === DETAIL[1] && JSON.stringify(dd.ratio) === JSON.stringify(DETAIL_RATIO) && JSON.stringify(dd.reduction) === '[1,1]'
      && JSON.stringify(ratios.at(-1)) === JSON.stringify(DETAIL_RATIO) && ir.stream === dd.src && ir.dst === idst && JSON.stringify([ir.reduction, ir.reduced, ir.dst_width, ir.dst_height, ir.taps]) === JSON.stringify([[1, 1], REDUCED, ...DETAIL, [DETAIL_TAPS, DETAIL_TAPS]]),
      `${MODEL}: INFO's request ${JSON.stringify(dd)}, the library's ratios ${JSON.stringify(ratios.at(-1))}; the run ${JSON.stringify(ir)}`);
    // INFO's offsets: y rows into the unit's destination (+0xb560), x to the resizer page's +0xb588 apart from it
    // (docs/hle-gaps/4.1.md 4.1.49), by which the rows start x pixels on (A-IMGPIPE-9, 4.1.51)
    ok(dd.dst === DETAIL_BANK && dd.dst_x === DETAIL_X && dd.dst_y === DETAIL_ROW && ir.dst === dd.dst + dd.dst_y * run.pitch + 2 * dd.dst_x && ir.dst_x === DETAIL_X && pm.unit.r(0xB588) === dd.dst_x,
      `${MODEL}: INFO's view offsets ${dd.dst_x}, ${dd.dst_y} (want ${DETAIL_X}, ${DETAIL_ROW}), the run ${ir.dst?.toString(16)} at the destination plus y rows and x pixels, +0xb588 ${pm.unit.r(0xB588)}`);
    const irow = 2 * DETAIL[0], igot = new Uint8Array(irow * DETAIL[1]);
    for (let y = 0; y < DETAIL[1]; y++) bus.read(idst + y * run.pitch, igot, y * irow, irow);
    const iwant = expectedView(pic, ...DETAIL, DETAIL_TAPS, [1, 1]).out;
    let iwrong = 0;
    for (let i = 0; i < igot.length; i++) if (igot[i] !== iwant[i]) iwrong++;
    // the frame around the view: the 24 pixels before each row hold the fill's bytes, as the 24 past it do; control: the
    // view's own first 24 pixels do not
    const strip = (x) => { const b = new Uint8Array(48 * DETAIL[1]); for (let y = 0; y < DETAIL[1]; y++) bus.read(idst - 2 * DETAIL_X + 2 * x + y * run.pitch, b, 48 * y, 48); return b; };
    const before = strip(0), past = strip(DETAIL_X + DETAIL[0]), fillPair = before.subarray(0, 4), filled = (b) => b.every((v, i) => v === fillPair[i & 3]);
    ok(filled(before) && filled(past) && !filled(strip(DETAIL_X)) && pl.stand_ins_in_use().includes('A-IMGPIPE-9'), `${MODEL}: the 24 pixels before INFO's view (${[...fillPair]}) are the fill's, as those past it: ${filled(before)}, ${filled(past)}; the view's own ${filled(strip(DETAIL_X))}`);
    const fi = lab.decoded_fit(TFT, lab.img_steps(TFT)), iused = pl.stand_ins_in_use();
    ok(iwrong === 0 && s.status().gui_name.endsWith('ID_ST_DISP_DETAIL') && fi?.path === 'fill' && fi.base === DETAIL_BANK && JSON.stringify(fi.src) === JSON.stringify(VIEW) && iused.includes('A-IMGPIPE-8') && !iused.includes('S-PLAYDEC'),
      `${MODEL}: INFO (${s.status().gui_name}): the detail view's ${igot.length} bytes against the test's averaged computation (${iwrong} differ); IMG1's frame ${JSON.stringify(fi && { ...fi, regs: undefined })}; A-IMGPIPE-8 in use ${iused.includes('A-IMGPIPE-8')}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

// The EVF's view per body (X, 2026-12-14; docs/hle-gaps/4.1.md 4.1.44, 4.1.49): its size, its offsets in the frame
// (x, y), the library's ratios and the prefilter's taps of the row it picks ([centre, next, outer]; the identity
// row 0's on E143 and E146, the row of the threshold 1663 on E147)
const EVF_VIEW = {
  E143: { view: [1600, 1066], at: [0, 67], ratio: [1036, 1037], taps: [128, 0, 0] },
  E146: { view: [1600, 1066], at: [0, 67], ratio: [1036, 1037], taps: [128, 0, 0] },
  E147: { view: [1024, 682], at: [0, 43], ratio: [1620, 1622], taps: [80, 31, -7] },
};
const IDENTITY = [128, 0, 0];
export async function evfPlaySession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { framesAt1620 } = await import('./test_imgpipe.mjs');
  const want = EVF_VIEW[MODEL], frame = MODELS[MODEL].panels.evf;
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', device: 'evf' }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, pm = ca.play_native;
    framesAt1620(s);                                                                // H-TESTFRAME
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); };
    ok(pm && s.device === 'evf', `${MODEL}: the play module native on the EVF: ${!!pm} ${s.device}`);
    idle(2000);
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700);
    key('s2', 'up'); key('s1', 'up'); idle(2000);
    ok(ca.card_images() === 1, `${MODEL}: the shot: ${ca.card_images()} pictures on the card`);
    key('play', 'down'); idle(100); key('play', 'up'); idle(900);
    const dec = pm.decodes[0] ?? {}, run = pm.unit.last() ?? {}, sim = lab.sim;
    // the request: the frame's width at 3:2, the view centred in the frame by the builder's rule
    const cy = frame[1] / 2 - Math.trunc(dec.dst_height / 2), cx = (frame[0] / 2 - Math.trunc(dec.dst_width / 2)) & ~1;
    ok(pm.decodes.length === 1 && pm.unit.runs === 1 && dec.dst === VIEW_BANK && dec.pitch === VIEW_PITCH && JSON.stringify([dec.dst_width, dec.dst_height]) === JSON.stringify(want.view)
      && JSON.stringify([dec.dst_x, dec.dst_y]) === JSON.stringify(want.at) && dec.dst_x === cx && dec.dst_y === cy && JSON.stringify(dec.ratio) === JSON.stringify(want.ratio),
      `${MODEL}: the EVF's request ${JSON.stringify(dec)} (${pm.decodes.length} requests, ${pm.unit.runs} runs), want ${JSON.stringify(want)} in ${frame}`);
    // the run's destination: the request's address plus y rows and x pixels (y not 0 here, so not the address alone)
    const at = dec.dst + dec.dst_y * 2 * dec.pitch + 2 * dec.dst_x;
    ok(run.dst === at && run.dst !== dec.dst && run.pitch === 2 * dec.pitch && run.dst_width === want.view[0] && run.dst_height === want.view[1] && pm.unit.r(0xB588) === dec.dst_x,
      `${MODEL}: the run writes the view at the destination plus ${dec.dst_y} rows (0x${at.toString(16)}): ${JSON.stringify(run)}`);
    // the prefilter: the library's row for the ratio (the first threshold the ratio does not exceed); A bit 8's
    // writer is called where either axis's row is not the identity, and the run then has its taps
    const T = pm.P.prefilter, u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    const row = (ratio) => {
      let i = 0;
      while (i < T.n - 1 && ratio > u16(T.thresholds + 2 * i)) i++;
      const r = sim.u32(T.rows + 4 * i) >>> 0;
      return [2, 4, 6].map((o) => (u16(r + o) << 16) >> 16);
    };
    const rows = (dec.ratio ?? []).map(row), id = rows.length === 2 && rows.every((r) => JSON.stringify(r) === JSON.stringify(IDENTITY));
    const runTaps = JSON.stringify(run.taps);
    ok(rows.length === 2 && rows.every((r) => JSON.stringify(r) === JSON.stringify(want.taps)) && JSON.stringify(row(1024 + 1)) === JSON.stringify(IDENTITY)
      && (id ? runTaps === '[null,null]' : runTaps === JSON.stringify([want.taps, want.taps])),
      `${MODEL}: the library's prefilter rows for ${dec.ratio}: ${JSON.stringify(rows)} (want ${want.taps}); the run's taps ${runTaps}`);
    s.frame();
    const img1 = s.last_planes?.planes?.IMG1 ?? {};
    ok(img1.result === 'drawn' && img1.base === VIEW_BANK && img1.w === frame[0] && img1.h === frame[1],
      `${MODEL}: IMG1 shows the fill's ${frame} frame from the bank: ${JSON.stringify(img1)}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

// playLargeSession (E143; docs/hle-gaps/4.1.md 4.1.48): the session above with the shot's picture the test's own 3240 x
// 2160 frame (H-TESTFRAME: s.picture_frame replaced, a pattern of 64 x 64 squares, so the file stays small): PLAY's
// 900 x 600 view takes the library's codes 1 and 1 (ratios 3689 and 3690), INFO's 474 x 316 the codes 3 and 3 (ratios
// 7012 and 7018) and the row 74, 33, -6; both run on the pipeline block's model through its reduction unit (1620 x
// 1080 and 810 x 540), each view's bytes the test's averaged computation; controls: the computation without the
// reduction (PLAY) and with the codes 1 and 1 (INFO) differ from it. At
// the packing's branch (0x504782cf) the job's record has the kind 10 at +16 (the play module's issue, 0x5048f39d) and
// +14 0, so the fixed-taps branch (0x504782f3, the kind 0's formats 2 to 5) is never taken; its row at 0x6065aece is
// 34, 29, 18
const LARGE = [3240, 2160], LARGE_RATIO = [3689, 3690], LARGE_DETAIL_RATIO = [7012, 7018], FIXED_ROW = [34, 29, 18];
const UNIT_CALL = 0x50478363, KIND_AT = 0x504782CF, FIXED_BRANCH = 0x504782F3, FIXED_TAPS = 0x6065AECE, PLAY_KIND = 10;
// H-TESTFRAME: the test's frame, Y in steps by 64 x 64 squares, Cb and Cr by 128 x 128 (the lab's rows Y Cb / Y Cr)
function largeFrame([w, h]) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    const r = new Uint8Array(2 * w);
    for (let x = 0; x < w; x++) { r[2 * x] = ((x >> 6) * 16 + (y >> 6) * 8) & 255; r[2 * x + 1] = x & 1 ? 128 + ((y >> 7) & 7) * 8 : 128 + ((x >> 7) & 7) * 8; }
    rows.push(r);
  }
  return [w, h, rows];
}
export async function playLargeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { A, MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') return { checks: 1, bad: [`playLargeSession runs on E143, not ${MODEL}`] };
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { expectedView } = await import('./test_imgpipe.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, ca = s.camapp, pm = ca.play_native, bus = sim.m.devices.bus;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); };
    const press = (k) => { key(k, 'down'); for (let t = 5; t <= 1000; t += 5) { idle(5); if (t === 100) key(k, 'up'); } };
    const u16 = (a) => { const b = sim.read(a, 2); return b[0] | b[1] << 8; };
    ok(JSON.stringify([0, 2, 4].map((k) => u16(A(FIXED_TAPS) + k))) === JSON.stringify(FIXED_ROW), `the fixed-taps row at ${A(FIXED_TAPS).toString(16)}: ${[0, 2, 4].map((k) => u16(A(FIXED_TAPS) + k))}`);
    s.picture_frame = () => largeFrame(LARGE);                                     // H-TESTFRAME
    idle(2000);
    key('s1', 'down'); idle(600); key('s2', 'down'); idle(700);
    key('s2', 'up'); key('s1', 'up'); idle(2000);
    const img = ca.images.at(-1), st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
    const file = img?.file ? vol.data(vol.find(img.file.path.slice(3).replaceAll('\\', '/'))) : null, pic = file ? decodeJpeg(file) : null;
    ok(pic?.width === LARGE[0] && pic?.height === LARGE[1], `the shot's file: ${file?.length} bytes, decoded ${pic?.width} x ${pic?.height}`);
    const ratios = [], kinds = [], units = [];
    let fixed = 0;
    lab.observe(A(PREFILTER_CALL), (l, r) => ratios.push([r.d0 & 0xFFFF, r.d1 & 0xFFFF]), 'test: the library\'s scale ratios');
    lab.observe(A(KIND_AT), (l, r) => { const rec = sim.u32(sim.u32((r.sp >>> 0) + 20) + 4) >>> 0; kinds.push([sim.read(rec + 16, 1)[0], u16(rec + 14)]); }, 'test: the job record\'s kind and +14');
    lab.observe(A(FIXED_BRANCH), () => { fixed += 1; }, 'test: the fixed-taps branch');
    lab.observe(A(UNIT_CALL), (l, r) => units.push(r.d0 & 0xFFFF), 'test: the unit\'s codes');
    // the destination's bytes against the averaged computation, and how many differ between it and the computation
    // with the control's codes (the lab's stream holds each 8 x 8 block's mean, so the first sample's computation
    // would agree with the average)
    const view = (dw, dh, taps, codes, other, dst, pitch) => {
      const row = 2 * dw, got = new Uint8Array(row * dh);
      for (let y = 0; y < dh; y++) bus.read(dst + y * pitch, got, y * row, row);
      const want = expectedView(pic, dw, dh, taps, codes).out, picked = expectedView(pic, dw, dh, taps, other).out;
      let wrong = 0, apart = 0;
      for (let i = 0; i < got.length; i++) { if (got[i] !== want[i]) wrong++; if (want[i] !== picked[i]) apart++; }
      return [wrong, apart];
    };
    press('play');
    const dec = pm.decodes[0] ?? {}, run = pm.unit.last() ?? {};
    const [pw, pa] = pic && run.dst ? view(...VIEW, TAPS, [1, 1], null, run.dst, run.pitch) : [-1, 0];
    ok(s.status().gui_name === DISP_SIMPLE && pm.unit.runs === 1 && dec.width === LARGE[0] && dec.dst_width === VIEW[0] && dec.dst_height === VIEW[1] && JSON.stringify(ratios) === JSON.stringify([LARGE_RATIO])
      && JSON.stringify(units) === JSON.stringify([0x101]) && JSON.stringify([run.reduction, run.reduced, run.taps]) === JSON.stringify([[1, 1], PICTURE, [TAPS, TAPS]]) && pw === 0 && pa > 0,
      `PLAY of ${LARGE.join(' x ')} (${s.status().gui_name}): the request ${dec.width} x ${dec.height} -> ${dec.dst_width} x ${dec.dst_height}, the library's ratios ${JSON.stringify(ratios)}, the unit's codes ${units.map((c) => c.toString(16))}; the run ${JSON.stringify({ reduction: run.reduction, reduced: run.reduced, taps: run.taps })}; ${pw} bytes differ from the averaged computation, ${pa} between it and the unreduced one`);
    press('info');
    const dd = pm.decodes.at(-1) ?? {}, ir = pm.unit.last() ?? {};
    const [iw, ia] = pic && ir.dst ? view(...DETAIL, DETAIL_TAPS, [3, 3], [1, 1], ir.dst, ir.pitch) : [-1, 0];
    ok(s.status().gui_name.endsWith('ID_ST_DISP_DETAIL') && pm.unit.runs === 2 && dd.dst_width === DETAIL[0] && dd.dst_height === DETAIL[1] && JSON.stringify(dd.reduction) === '[3,3]' && JSON.stringify(ratios.at(-1)) === JSON.stringify(LARGE_DETAIL_RATIO)
      && units.at(-1) === 0x303 && ir.dst === DETAIL_BANK + DETAIL_ROW * run.pitch + 2 * DETAIL_X && JSON.stringify([ir.reduction, ir.reduced, ir.dst_width, ir.dst_height, ir.taps]) === JSON.stringify([[3, 3], REDUCED, ...DETAIL, [DETAIL_TAPS, DETAIL_TAPS]]) && iw === 0 && ia > 0,
      `INFO (${s.status().gui_name}): the request ${JSON.stringify({ dst_width: dd.dst_width, dst_height: dd.dst_height, reduction: dd.reduction })}, the library's ratios ${JSON.stringify(ratios.at(-1))}, the unit's codes ${units.map((c) => c.toString(16))}; the run ${JSON.stringify({ dst: ir.dst, reduction: ir.reduction, reduced: ir.reduced, taps: ir.taps })}; ${iw} bytes differ from the averaged computation, ${ia} between it and the codes 1 and 1's`);
    ok(JSON.stringify(kinds) === JSON.stringify([[PLAY_KIND, 0], [PLAY_KIND, 0]]) && fixed === 0 && pl.stand_ins_in_use().includes('A-IMGPIPE-8'),
      `the job's record at the branch: [kind, +14] ${JSON.stringify(kinds)} (want the play module's kind 10 and 0 twice); the fixed-taps branch taken ${fixed} times`);
  } catch (e) { bad.push(`${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

// playPartsSession (docs/hle-gaps/4.1.md 4.1.51): PLAY and INFO of a file above the loader's 0x40000 bytes (0x518a4f55):
// the shot's picture the test's own 3240 x 2160 frame with a pseudo-random mean in each 8 x 8 block (H-TESTFRAME), a file
// of about 440 KB. Each view's request is one decode in two issues: the first with the 0x40000 bytes loaded, at whose
// end the codec stops (phase 10 of the library's callback), the second with the rest (0x504818db with -1); one run each,
// the view's bytes the test's own computation from the whole file; A-IMGPIPE-10 in use. Control: the same frame in
// 64 x 64 squares (playLargeSession's) makes a file below the piece, decoded in one part without it
function noisyFrame([w, h]) {
  let seed = 12345;
  const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 24, cols = Math.ceil(w / 8), means = () => Array.from({ length: cols }, rnd), rows = [];
  let ys, cb, cr;
  for (let y = 0; y < h; y++) {
    if (y % 8 === 0) { ys = means(); cb = means(); cr = means(); }
    const r = new Uint8Array(2 * w);
    for (let x = 0; x < w; x++) { r[2 * x] = ys[x >> 3]; r[2 * x + 1] = (x & 1 ? cr : cb)[x >> 4]; }
    rows.push(r);
  }
  return [w, h, rows];
}
const LOAD_PIECE = 0x40000;
export async function playPartsSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { expectedView } = await import('./test_imgpipe.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, pm = ca.play_native, bus = lab.sim.m.devices.bus, used = () => pl.stand_ins_in_use().includes('A-IMGPIPE-10');
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); };
    const press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(900); };
    const shot = (frame) => {
      s.picture_frame = () => frame;                                                  // H-TESTFRAME
      idle(2000);
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700);
      key('s2', 'up'); key('s1', 'up'); idle(2000);
      const img = ca.images.at(-1), st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
      return vol.data(vol.find(img.file.path.slice(3).replaceAll('\\', '/')));
    };
    // the stream's limit at each go on (+0xae0c as 0x504818db writes it)
    const adds = [], unit = pm.unit, goOn = unit.goOn.bind(unit);
    unit.goOn = (v) => { adds.push(unit.r(0xAE0C)); return goOn(v); };
    // the control first: PLAY of the small file, then back to shooting
    const small = shot(largeFrame(LARGE));
    press('play');
    ok(small.length < LOAD_PIECE && pm.decodes.length === 1 && pm.decodes[0].parts === undefined && pm.unit.runs === 1 && pm.unit.last().stops === undefined && !adds.length && !used(),
      `${MODEL}: PLAY of a ${small.length}-byte file: one part (${JSON.stringify(pm.decodes[0]?.parts)}), ${pm.unit.runs} run, ${adds.length} goes on, A-IMGPIPE-10 ${used()}`);
    press('play');
    const file = shot(noisyFrame(LARGE)), pic = decodeJpeg(file);
    ok(file.length > LOAD_PIECE && file.length < 2 * LOAD_PIECE && pic.width === LARGE[0] && pic.height === LARGE[1], `${MODEL}: the shot's file: ${file.length} bytes, ${pic.width} x ${pic.height}`);
    for (const [k, state, size, taps, codes] of [['play', 'ID_ST_DISP_SIMPLE', VIEW, TAPS, [1, 1]], ['info', 'ID_ST_DISP_DETAIL', DETAIL, DETAIL_TAPS, [3, 3]]]) {
      const n = pm.decodes.length, runs = pm.unit.runs, waits = pm.waits;
      adds.length = 0;
      press(k);
      const dec = pm.decodes.at(-1), run = pm.unit.last(), row = 2 * size[0], got = new Uint8Array(row * size[1]);
      for (let y = 0; y < size[1]; y++) bus.read(run.dst + y * run.pitch, got, y * row, row);
      const want = expectedView(pic, ...size, taps, codes).out, wrong = got.reduce((a, b, i) => a + (b !== want[i] ? 1 : 0), 0);
      ok(s.status().gui_name.endsWith(state) && pm.decodes.length === n + 1 && dec.parts === 2 && pm.waits === waits + 2 && pm.unit.runs === runs + 1 && run.stops === 1 && run.bytes === file.length
        && JSON.stringify(adds) === JSON.stringify([0xffffffff]) && run.dst === dec.dst + dec.dst_y * run.pitch + 2 * dec.dst_x && wrong === 0 && used(),
        `${MODEL}: ${k} (${s.status().gui_name}): ${pm.decodes.length - n} request in ${dec.parts} parts, the limits at the goes on ${adds.map((v) => v.toString(16))}, ${pm.unit.runs - runs} run of ${run.bytes} bytes after ${run.stops} stop; ${wrong} bytes differ from the whole file's computation`);
    }
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const parts = process.argv.includes('--parts'), large = process.argv.includes('--large'), r = parts ? await playPartsSession() : large ? await playLargeSession() : await playBodySession();
  console.log(`${parts ? 'the play module\'s view decode of a file above 0x40000 bytes' : large ? 'the play module\'s pre-reduction codes 3 with a 3240 x 2160 picture' : 'the play module natively under control camapp 3'} (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  const e = DRAM === null && !large && !parts ? await evfPlaySession() : { checks: 0, bad: [] };
  if (DRAM === null && !large && !parts) console.log(`the EVF's view (${MODEL}): ${e.checks - e.bad.length}/${e.checks}`);
  e.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length || e.bad.length ? 1 : 0);
}
