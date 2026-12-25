// Playback's enlarged view under control camapp 3 on the body of OM_EMU_MODEL (E143, E146, E147; docs/hle-gaps/4.8.md
// 4.8.40; X on all three):
//   playZoomSession  one picture of 1620 x 1080 (the lab's own size; H-TESTFRAME: the test's own frame, every 8 x 8
//                    block apart from its neighbours), PLAY, then the main dial. The view decode leaves the codec's picture
//                    in its work buffer, which holds the independent decoder's samples (A-IMGPIPE-14). MAIN+1 enters
//                    ID_ST_ZOOM_MODE2 at two times the view, MAIN+1 again goes to three times, RIGHT and DOWN move the
//                    part shown: after each the bank IMG1 shows is the test's own scale of the part of the card's file
//                    around the centre the words name, one memory program a step, and the composite's picture is the
//                    bank's. The navigator (the whole picture by 4 and 4, 405 x 270, then in two steps to its place,
//                    A-IMGPIPE-15) is the test's own two scales of the file, and is in each later step's bank. MAIN-1 goes back to two times and then to
//                    the single-frame view with its decode.
//                    A second picture of 2592 x 1944, whose two times view is a reduction by 1.6: the prefilter on a
//                    part of the source, against the test's computation over the whole picture.
//                    Control: with the work buffer cleared and the decode's write of it left out, as before 4.8.40, the
//                    enlarged view is all zero
//                    A swipe to the other picture, a tap (the zoom bar appears) and a tap on the bar (4.8.45): the camera
//                    asks for the picture's face search first, on E143 the luma plane of 640 x 426 in the image format
//                    3076 (A-IMGPIPE-22), against the test's scale of the file's luma and, the control, of the other
//                    file's; then the enlarged view, the bank and the composite against the file as above
//   node emu/test/test_playzoom.mjs    (OM_EMU_MODEL=E146 / E147 for the other bodies)
import { fileURLToPath } from 'node:url';

const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', ZOOM = 'SS_PLAY_SINGLE/ID_ST_ZOOM_MODE2', TFT = 2, VIEW = [900, 600];
const PICTURE = [1620, 1080], LARGE = [2592, 1944], BLOCK = 8;
// the parts of the 1620 x 1080 picture the library asks for at two and three times the view (X: the steps 0xe65 and
// 0x997 of 1/4096 pixel give them, (part - 1) * 4096 / 899), and of the 2592 x 1944 one at two times, with the library's
// prefilter row for its ratio 1.62
const PART = { 2: [810, 540], 3: [540, 360] }, PART_LARGE = [1458, 972], TAPS_LARGE = [80, 31, -7];
// the navigator's two scales (X): the picture by the codes 3 and 3 to a work image, then to its place
const NAV_CODES = [3, 3], NAV_TAPS = [68, 34, -4];
// the part the zoom bar's tap at BAR shows (X: the steps 0x4c9 and 0x4c8 of 1/4096 pixel, six times the view), and the face search's picture
// with the library's prefilter row for its ratio 2.53
const BAR = [850, 300], PART_BAR = [270, 180], FACE = [640, 426], FACE_TAPS = [50, 33, 6];
const STAND_INS = ['S-IMGPIPE', 'A-IMGPIPE-4', 'A-IMGPIPE-8', 'A-IMGPIPE-14', 'A-IMGPIPE-15'];
const VIEW_IMG = 1, VIEW_ALL = 0x3f;

// H-TESTFRAME: the test's frame, each 8 x 8 block's Y, Cb and Cr from its place (the lab's stream keeps block means)
function testFrame([w, h]) {
  return [w, h, Array.from({ length: h }, (_, y) => {
    const r = new Uint8Array(2 * w), v = Math.floor(y / BLOCK);
    for (let x = 0; x < w; x++) {
      const u = Math.floor(x / BLOCK), c = u >> 1;
      r[2 * x] = 30 + ((u * 37 + v * 59) % 190); r[2 * x + 1] = x & 1 ? 70 + ((c * 13 + v * 29) % 110) : 70 + ((c * 31 + v * 17) % 110);
    }
    return r;
  })];
}

export async function playZoomSession() {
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
    const s = pl.session, lab = s.lab, ca = s.camapp, pm = ca.play_native, { bus, imgpipe } = lab.sim.m.devices;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); };
    const press = (k) => { key(k, 'down'); idle(100); key(k, 'up'); idle(900); };
    // one step of the main dial or a key, and the runs it made but for the face detection's (E146's and E147's scale of the
    // picture into the image format 3079, docs/hle-gaps/4.3.md 4.3.42, once a picture), which `faces` keeps
    const faces = [];
    const step = (what) => { const n = imgpipe.runs; if (typeof what === 'number') { s.dial_input('main', what); idle(1500); } else press(what); const made = imgpipe.log.filter((r) => r.n > n); faces.push(...made.filter((r) => r.format === 3079)); return made.filter((r) => r.format !== 3079); };
    const gui = () => s.status().gui_name;
    const read = (at, pitch, w, h) => { const o = new Uint8Array(2 * w * h); for (let y = 0; y < h; y++) bus.read(at + y * pitch, o, 2 * w * y, 2 * w); return o; };
    const shot = (size) => {
      const frame = testFrame(size);
      s.picture_frame = () => frame;                                                  // H-TESTFRAME
      idle(1500);
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
      const im = ca.images.at(-1), st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
      return decodeJpeg(vol.data(vol.find(im.file.path.slice(3).replaceAll('\\', '/'))));
    };
    // the part's centre of the last run (the word (2c - 1) * 8), and the pixels of a run's bank that differ from the test's
    // scale of that part, in the navigator's place (box [x, y, w, h] of the view) from the navigator's image where given
    const centre = () => [0x249c, 0x24a0].map((o) => (imgpipe.r(o) / 8 + 1) / 2);
    const against = (run, pic, part, [cx, cy], taps, box, image = null) => {
      const want = expectedView(pic, ...VIEW, taps, null, false, { w: part[0], h: part[1], cx, cy }).out, got = read(run.dst, run.pitch, ...VIEW);
      let wrong = 0, zero = 0;
      for (let y = 0; y < VIEW[1]; y++) for (let x = 0; x < VIEW[0]; x++) {
        const o = 2 * (y * VIEW[0] + x);
        if (!got[o] && !got[o + 1]) zero++;
        if (x >= box[0] && x < box[0] + box[2] && y >= box[1] && y < box[1] + box[3]) {
          const i = 2 * ((y - box[1]) * box[2] + x - box[0]);
          if (image && (got[o] !== image[i] || got[o + 1] !== image[i + 1])) wrong++;
        } else if (got[o] !== want[o] || got[o + 1] !== want[o + 1]) wrong++;
      }
      return { wrong, zero };
    };
    // the composite's own pixels (the lab's view mask: the plane alone) against IMG1's bank
    const composite = (run) => {
      lab.vsc.set_view(TFT, VIEW_IMG);
      const e = lab.compose('tft', false, false);
      lab.vsc.set_view(TFT, VIEW_ALL);
      const img1 = e.planes?.IMG1 ?? {}, plane = read(run.dst, run.pitch, ...VIEW), top = img1.y0 ?? 0;
      let off = 0;
      for (let y = 0; y < VIEW[1]; y++) for (let x = 0; x < VIEW[0]; x++) {
        const o = 2 * (y * VIEW[0] + x), pair = o & ~3;
        if (e.words[(y + top) * e.header.width + x] !== ((plane[o] | plane[pair + 1] << 8 | plane[pair + 3] << 16) >>> 0)) off++;
      }
      return { ok: e.status === 'NONE' && img1.result === 'drawn' && img1.base === run.dst && off === 0, status: e.status, base: img1.base, off };
    };

    const pic = shot(PICTURE);
    press('play');
    const view = imgpipe.last(), work = view?.work ?? 0, wp = (imgpipe.r(0xb010) << 4) >>> 0, pairs = read(work, wp, ...PICTURE), [Y, B, R] = pic.components;
    let wwrong = 0;
    for (let y = 0; y < PICTURE[1]; y++) for (let x = 0; x < PICTURE[0]; x++) {
      const o = 2 * (y * PICTURE[0] + x);
      if (pairs[o] !== Y.samples[y * Y.width + x] || pairs[o + 1] !== (x & 1 ? R : B).samples[y * B.width + (x >> 1)]) wwrong++;
    }
    ok(gui() === SINGLE && pm.decodes.length === 1 && pic.width === PICTURE[0] && pic.height === PICTURE[1] && wwrong === 0,
      `${MODEL}: PLAY (${gui()}): the view decode's work buffer 0x${work.toString(16)}, rows ${wp} bytes apart, holds the file's ${pic.width} x ${pic.height} samples as 3074 pairs (${wwrong} pixels differ)`);

    // MAIN+1: two times, and the navigator
    let runs = step(1);
    const [big, small, nav] = runs, box = nav && [(nav.dst - nav.dst_x * 2 - big.dst) % big.pitch / 2 + nav.dst_x, Math.floor((nav.dst - big.dst) / big.pitch), nav.dst_width, nav.dst_height];
    ok(gui() === ZOOM && runs.length === 3 && runs.every((r) => r.memory) && big.src === work && big.src_pitch === wp && small?.src === work && nav?.src === small?.dst && pm.decodes.length === 1
      && faces.length === (MODEL === 'E143' ? 0 : 1) && faces.every((r) => r.src === work),
      `${MODEL}: MAIN+1 enters ${gui()} by three memory programs, from the work buffer and the navigator's own image: ${JSON.stringify(runs)}; the face detection's ${JSON.stringify(faces)}`);
    // the centre of the first run: its words are gone, its first position names it
    const at = (r) => [0, 1].map((k) => ((r.from[k] + Math.trunc((r.step[k] * (VIEW[k] - 1)) / 2)) / 2048 + 1) / 2);
    let v = against(big, pic, PART[2], at(big), null, box), c = composite(big);
    ok(v.wrong === 0 && big.part === true && c.ok, `${MODEL}: two times: the bank is the test's scale of ${PART[2]} around ${at(big)} (${v.wrong} pixels differ), the composite the bank's: ${JSON.stringify(c)}`);
    // the navigator: the work image's size, then its place
    const mid = expectedView(pic, small.dst_width, small.dst_height, NAV_TAPS, NAV_CODES).out, mw = small.dst_width, mh = small.dst_height;
    const planes = { components: [[mw, (i) => 2 * i], [mw >> 1, (i) => 4 * i + 1], [mw >> 1, (i) => 4 * i + 3]].map(([width, o]) => ({ width, height: mh, samples: Uint8Array.from({ length: width * mh }, (_, i) => mid[o(i)]) })) };
    const nwant = expectedView(planes, nav.dst_width, nav.dst_height, nav.taps[0]).out, ngot = read(nav.dst, nav.pitch, nav.dst_width, nav.dst_height), nwrong = ngot.reduce((n, b, i) => n + (b !== nwant[i] ? 1 : 0), 0);
    ok(JSON.stringify([small.reduction, small.reduced]) === JSON.stringify([NAV_CODES, [405, 270]]) && nwrong === 0 && imgpipe.partial_runs === 1,
      `${MODEL}: the navigator: by ${small.reduction?.map((x) => x + 1)} to ${small.reduced}, ${mw} x ${mh}, then ${nav.dst_width} x ${nav.dst_height} at ${box}: the test's two scales (${nwrong} bytes differ)`);

    // MAIN+1: three times, then the part moved by RIGHT and by DOWN
    const seen = [];
    for (const [what, name] of [[1, 'MAIN+1, three times'], ['right', 'RIGHT'], ['down', 'DOWN']]) {
      runs = step(what);
      const run = runs.at(-1), xy = centre();
      v = against(run, pic, PART[3], xy, null, box, nwant); c = composite(run); seen.push(xy);
      ok(gui() === ZOOM && runs.length === 1 && run.memory && run.src === work && v.wrong === 0 && c.ok,
        `${MODEL}: ${name} (${gui()}, ${runs.length} runs): the bank is the test's scale of ${PART[3]} around ${xy} with the navigator's image in its place (${v.wrong} pixels differ), the composite the bank's: ${JSON.stringify(c)}`);
    }
    ok(seen[1][0] > seen[0][0] && seen[1][1] === seen[0][1] && seen[2][0] === seen[1][0] && seen[2][1] > seen[1][1] && seen[0][0] === PICTURE[0] / 2 && seen[0][1] === PICTURE[1] / 2,
      `${MODEL}: the part's centre from the picture's, right and down: ${JSON.stringify(seen)}`);
    ok(STAND_INS.every((x) => pl.stand_ins_in_use().includes(x)), `${MODEL}: the stand-ins ${STAND_INS.filter((x) => !pl.stand_ins_in_use().includes(x))} are missing`);
    // MAIN-1: two times, then the single frame with its decode
    runs = step(-1);
    v = against(runs.at(-1), pic, PART[2], centre(), null, box, nwant);
    ok(gui() === ZOOM && runs.length === 1 && v.wrong === 0, `${MODEL}: MAIN-1 (${gui()}): two times around ${centre()} (${v.wrong} pixels differ)`);
    runs = step(-1);
    const back = runs.at(-1), bgot = back && read(back.dst, back.pitch, ...VIEW), bwant = expectedView(pic, ...VIEW, NAV_TAPS).out, bwrong = bgot?.reduce((n, b, i) => n + (b !== bwant[i] ? 1 : 0), 0);
    ok(gui() === SINGLE && runs.length === 1 && back.stream !== undefined && pm.decodes.length === 2 && bwrong === 0 && composite(back).ok, `${MODEL}: MAIN-1 again: ${gui()}, ${runs.length} run, the view decode's (${bwrong} bytes differ)`);

    // the control: the decode's write of its work buffer left out and the buffer cleared; the same detent
    const rows = imgpipe.codecRows.bind(imgpipe);
    press('play');
    imgpipe.codecRows = (...a) => ({ ...rows(...a), rows: 0 });
    bus.write(work, new Uint8Array(wp * PICTURE[1]));
    press('play');
    runs = step(1);
    v = against(runs[0], pic, PART[2], at(runs[0]), null, box);
    ok(gui() === ZOOM && v.wrong > 0 && v.zero >= VIEW[0] * VIEW[1] - box[2] * box[3], `${MODEL}: the control: without the write the enlarged view is zero (${v.zero} pixels of ${VIEW[0] * VIEW[1]})`);
    imgpipe.codecRows = rows;
    step(-1);
    press('play');

    // a picture above twice the view: the prefilter on a part
    const large = shot(LARGE);
    press('play');
    const n = pm.decodes.length;
    runs = step(1);
    const lr = runs[0], lbox = runs[2] && [(runs[2].dst - lr.dst) % lr.pitch / 2, Math.floor((runs[2].dst - lr.dst) / lr.pitch), runs[2].dst_width, runs[2].dst_height];
    v = against(lr, large, PART_LARGE, at(lr), TAPS_LARGE, lbox);
    ok(gui() === ZOOM && large.width === LARGE[0] && pm.decodes.length === n && runs.length === 3 && lr.part === true && JSON.stringify(lr.taps) === JSON.stringify([TAPS_LARGE, TAPS_LARGE]) && v.wrong === 0 && composite(lr).ok,
      `${MODEL}: ${LARGE.join(' x ')} at two times (${gui()}): the part ${PART_LARGE} around ${at(lr)} of the prefiltered picture (${v.wrong} pixels differ): ${JSON.stringify(lr)}`);

    // a swipe on from the last picture to the first, then two taps at the zoom bar's place: the first shows the bar
    step(-1);
    const touch = (action, x, y) => { pl.run_input({ type: 'touch', action, x, y }); ca.pump(); };
    const tap = ([x, y]) => { touch('down', x, y); idle(150); touch('up', x, y); idle(1300); };
    touch('down', 700, 300);
    for (let x = 650; x >= 200; x -= 75) { idle(50); touch('move', x, 300); }
    touch('up', 200, 300); idle(1500);
    const swiped = gui(), n0 = imgpipe.runs;
    tap(BAR);
    const bared = gui(), n1 = imgpipe.runs, lumas = imgpipe.luma_runs;
    tap(BAR);
    const made = imgpipe.log.filter((r) => r.n > n1), face = made.find((r) => r.format), view2 = made.findLast((r) => r.dst_width === VIEW[0] && r.dst_height === VIEW[1]);
    const nav2 = made.at(-1), vbox = view2 && [(nav2.dst - (nav2.dst_x ?? 0) * 2 - view2.dst) % view2.pitch / 2 + (nav2.dst_x ?? 0), Math.floor((nav2.dst - view2.dst) / view2.pitch), nav2.dst_width, nav2.dst_height];
    ok(swiped === SINGLE && n1 === n0 && gui() === ZOOM && imgpipe.luma_runs === lumas + (MODEL === 'E143' ? 1 : 0) && face?.format === (MODEL === 'E143' ? 3076 : 3079) && view2?.memory,
      `${MODEL}: a swipe (${swiped}), a tap (${bared}, ${n1 - n0} runs) and a tap on the zoom bar (${gui()}): ${JSON.stringify(made)}`);
    if (MODEL === 'E143') {
      const plane = new Uint8Array(face.pitch * face.dst_height), far = (p) => { const want = expectedView(p, ...FACE, FACE_TAPS).out; let k = 0; for (let y = 0; y < FACE[1]; y++) for (let x = 0; x < FACE[0]; x++) if (plane[y * face.pitch + x] !== want[2 * (y * FACE[0] + x)]) k++; return k; };
      bus.read(face.dst, plane);
      const wrong = far(pic), other = far({ components: large.components.map((c, k) => ({ ...c, width: PICTURE[0] >> (k ? 1 : 0), height: PICTURE[1], samples: c.samples })) });
      ok(face.dst_width === FACE[0] && face.dst_height === FACE[1] && face.pitch === FACE[0] && wrong === 0 && other > FACE[0] * FACE[1] / 2 && pl.stand_ins_in_use().includes('A-IMGPIPE-22'),
        `${MODEL}: the face search's plane: the luma of the file at ${face.dst_width} x ${face.dst_height}, a byte a pixel (${wrong} bytes differ; ${other} from the other picture's)`);
    }
    v = against(view2, pic, PART_BAR, at(view2), null, vbox); c = composite(view2);
    ok(v.wrong === 0 && c.ok, `${MODEL}: the zoom bar's view: the bank is the test's scale of ${PART_BAR} around ${at(view2)} (${v.wrong} pixels differ), the composite the bank's: ${JSON.stringify(c)}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const r = await playZoomSession();
  console.log(`playback's enlarged view (${MODEL}): ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
