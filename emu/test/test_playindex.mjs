// Playback's index view under control camapp 3 on the body of OM_EMU_MODEL (E143, E146, E147; docs/hle-gaps/4.8.md
// 4.8.37; X on all three):
//   playIndexSession  three pictures of three scenes, PLAY, then the main dial's -1 detent: the GUI reaches
//                    SS_PLAY_INDEX/ID_ST_INDEX_DISPLAY and the frame composes with IMG1 on the index view's plane, which
//                    the pipeline block's copy of the module's page attached (PLAY_EXEC's command 10, native; the
//                    memory program from a part of its source): the IMG edge guard's decoded_fit takes that run. Each
//                    picture's cell of 144 x 108 holds the thumbnail out of its own file on the card, decoded by the
//                    independent decoder and scaled by the test's own computation (on the plane through the copy's step,
//                    in the second page as scaled), between the cells is the page's fill, and the composite's picture is
//                    the plane's. A detent the other way returns to the single-frame view, with the live view's scene on.
//                    Control: with the synchronous send answered E_OK undone, as before 4.8.37, no run writes the
//                    plane, no cell holds its thumbnail and the guard refuses the frame (IMG_EDGE_UNKNOWN)
//   node emu/test/test_playindex.mjs    (OM_EMU_MODEL=E146 / E147 for the other bodies)
import { fileURLToPath } from 'node:url';

const INDEX = 'SS_PLAY_INDEX/ID_ST_INDEX_DISPLAY', SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', TFT = 2;
// the plane (X): 900 x 565 pixels at a pitch of 960, its pages apart from it; the cells' first pixels, left to right in
// the pictures' order, their size, the EXIF thumbnail's size and the library's prefilter row for the ratio 160 / 144
const PLANE = [900, 565], PITCH = 1920, CELLS = [[54, 2], [212, 2], [370, 2]], CELL = [144, 108], THUMB = [160, 120], TAPS = [112, 17, -9];
// The page the module draws (X): the cells from its row 4, and its copy to the plane, 564 rows of it (the request's 565
// trimmed to an even size, 0x518a6017) to 565: the centre row 284 of the request, so the source's row 283.5 (D: (2c - 1)
// * 8 sixteenths, 0x504785b3..c8), and the library's step floor(563 * 4096 / 564); plane row y shows row0 + step * y,
// 1/4096 of a row. The second page's cells are copied one to one, 565 rows on
const PAGE_ROW = 4, STEP = Math.floor((563 * 4096) / 564), ROW0 = 283.5 * 4096 - STEP * 282;
const PAGE_PAIR = [0x0b, 0x80, 0x0b, 0x80], PRESETS = ['static', 'chart', 'race'];
const VIEW_IMG = 1, VIEW_ALL = 0x3f;
const STAND_INS = ['S-IMGPIPE', 'S-IMGPRO', 'A-IMGPIPE-4', 'A-IMGPIPE-5', 'A-IMGPIPE-9', 'A-IMGPRO-2'];

export async function playIndexSession({ undone = false } = {}) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const SC = await import('../src/lab/scene.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { expectedView } = await import('./test_imgpipe.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' }, env);
  const tag = `${MODEL}${undone ? ', the control' : ''}`;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, { bus, imgpipe, imgpro } = lab.sim.m.devices;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, d) => { s.key(k, d); ca.pump(); };
    if (undone) {
      const sync = lab._sync_send;
      lab._sync_send = (h, r) => { const pm = ca.play_native; ca.play_native = null; try { return sync(h, r); } finally { ca.play_native = pm; } };
    }
    idle(1500);
    s.scene_input({ liveview: true });
    for (const preset of PRESETS) {
      // the picture's scene (S-CARD's view of the release to come: under the native take the S2 press's own is a
      // release late, 4.8.37 Open)
      ca.views.set(ca.release + 1, { scene: SC.applySceneChange(SC.defaultScene(), { preset }), t: 1, frame_no: 1, capture: null });
      key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(2000);
    }
    key('play', 'down'); idle(100); key('play', 'up'); idle(900);
    ok(ca.card_images() === 3 && s.status().gui_name === SINGLE, `${tag}: three pictures and PLAY: ${ca.card_images()}, ${s.status().gui_name}`);
    const runs0 = imgpipe.runs;
    s.dial_input('main', -1); idle(1500);
    const gui = s.status().gui_name, runs = imgpipe.log.filter((r) => r.n > runs0);
    const e = lab.compose('tft', false, false), regs = lab.img_steps(TFT, true), base = regs?.[5] != null ? (regs[5] << 4) >>> 0 : null;
    const refusal = e.errors.find((x) => x.name === 'IMG_EDGE_UNKNOWN') ?? null, img1 = e.planes?.IMG1 ?? {};
    // the thumbnails out of the card's files
    const st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
    const thumbs = ca.images.map((im) => {
      const f = vol.data(vol.find(im.file.path.slice(3).replaceAll('\\', '/')));
      for (let i = 2; i + 3 < f.length; i++) if (f[i] === 0xff && f[i + 1] === 0xd8 && f[i + 2] === 0xff) { const d = decodeJpeg(f.subarray(i)); if (d.width === THUMB[0] && d.height === THUMB[1]) return d; }
      return null;
    });
    const read = (x, y, w, h) => { const o = new Uint8Array(2 * w * h); for (let k = 0; k < h; k++) bus.read(base + (y + k) * PITCH + 2 * x, o, 2 * w * k, 2 * w); return o; };
    const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
    const cells = thumbs.map((t) => t && expectedView(t, ...CELL, TAPS).out), row = 2 * CELL[0];
    // a cell on the shown plane: the page's rows around it, the fill above and below, through the copy's step
    const shown = (cell, y0) => {
      const page = (r, i) => (r >= PAGE_ROW && r < PAGE_ROW + CELL[1] ? cell[(r - PAGE_ROW) * row + i] : PAGE_PAIR[i & 3]), out = new Uint8Array(cell.length);
      for (let y = 0; y < CELL[1]; y++) {
        const at = ROW0 + STEP * (y0 + y), r = Math.floor(at / 4096), f = at - r * 4096;
        for (let i = 0; i < row; i++) out[y * row + i] = Math.floor((page(r, i) * (4096 - f) + page(r + 1, i) * f + 2048) / 4096);
      }
      return out;
    };
    const want = cells.map((c, k) => c && shown(c, CELLS[k][1])), got = CELLS.map(([x, y]) => read(x, y, ...CELL));
    const wrong = got.map((g, k) => (want[k] ? differ(g, want[k]) : -1));
    const second = CELLS.map(([x, y], k) => (cells[k] ? differ(read(x, PLANE[1] + y, ...CELL), cells[k]) : -1));
    if (undone) {
      ok(refusal !== null && !runs.some((r) => r.dst === base) && wrong.every((n) => n > 0),
        `${tag}: no run writes the plane and the frame is refused: ${JSON.stringify(refusal)}, the cells' bytes that differ ${wrong}`);
      return { checks, bad };
    }
    ok(gui === INDEX && e.status === 'NONE' && refusal === null && img1.result === 'drawn' && img1.base === base && img1.stride === PITCH && img1.w === PLANE[0] && img1.h === PLANE[1],
      `${tag}: the detent opens the index view (${gui}) and its frame composes (${e.status}, ${JSON.stringify(refusal)}): ${JSON.stringify(img1)}`);
    const page = runs.find((r) => r.dst === base), fit = lab.decoded_fit(TFT, regs);
    ok(page?.memory === true && page.part === true && page.dst_width === PLANE[0] && page.dst_height === PLANE[1] && page.pitch === PITCH && fit?.path === 'decode' && fit.base === base,
      `${tag}: the page's copy, the memory program from a part of its source, is the recorded attach: ${JSON.stringify(page)}; the guard's ${JSON.stringify(fit && { ...fit, regs: undefined })}`);
    const scaled = runs.filter((r) => r.memory && r.dst_width === CELL[0]), copies = imgpro.log.filter((r) => r.mode === 1);
    ok(scaled.length === 6 && JSON.stringify(scaled.slice(0, 3).map((r) => r.dst_x)) === JSON.stringify(CELLS.map(([x]) => x)) && copies.length === 3 && imgpro.rect_copies === 3
      && copies.every((r) => r.bytes === 2 * CELL[0] && r.rows === CELL[1] && r.pitch === PITCH),
      `${tag}: each thumbnail scaled twice at its cell's x (${scaled.map((r) => r.dst_x)}) and its cell copied by the imgpro unit: ${JSON.stringify(copies)}`);
    ok(wrong.every((n) => n === 0) && second.every((n) => n === 0) && cells.every((w, k) => differ(w, cells[(k + 1) % 3]) > 1000),
      `${tag}: the three cells hold their own files' thumbnails, which differ from each other (${wrong} bytes differ; in the second page ${second})`);
    // the composite's own pixels: the plane alone (the lab's view mask), each the plane's Y with its pair's Cb and Cr
    lab.vsc.set_view(TFT, VIEW_IMG);
    const alone = lab.compose('tft', false, false);
    lab.vsc.set_view(TFT, VIEW_ALL);
    const plane = read(0, 0, ...PLANE), top = img1.y0;
    let off = 0;
    for (let y = 0; y < PLANE[1]; y++) for (let x = 0; x < PLANE[0]; x++) {
      const o = 2 * (y * PLANE[0] + x), pair = o & ~3;
      if (alone.words[(y + top) * alone.header.width + x] !== ((plane[o] | plane[pair + 1] << 8 | plane[pair + 3] << 16) >>> 0)) off++;
    }
    ok(alone.status === 'NONE' && top === 2 && off === 0, `${tag}: the composite's picture from row ${top} is the plane's (${off} pixels differ)`);
    const gap = read(CELLS[0][0] + CELL[0], 2, 14, 100);
    ok(gap.every((b, i) => b === PAGE_PAIR[i & 3]), `${tag}: between the cells the page's fill: ${[...gap.subarray(0, 8)]}`);
    const used = pl.stand_ins_in_use();
    ok(STAND_INS.every((x) => used.includes(x)), `${tag}: the stand-ins ${STAND_INS.filter((x) => !used.includes(x))} are missing`);
    s.dial_input('main', 1); idle(1500);
    const back = lab.compose('tft', false, false);
    ok(s.status().gui_name === SINGLE && back.status === 'NONE' && !back.errors.some((x) => x.name === 'IMG_EDGE_UNKNOWN'),
      `${tag}: the detent back: ${s.status().gui_name}, ${JSON.stringify(back.errors)}`);
  } catch (e) { bad.push(`${tag}: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await playIndexSession(), c = await playIndexSession({ undone: true });
  console.log(`playback's index view: ${r.checks - r.bad.length}/${r.checks}; the control: ${c.checks - c.bad.length}/${c.checks}`);
  [...r.bad, ...c.bad].forEach((x) => console.log('  ', x));
  process.exit(r.bad.length || c.bad.length ? 1 : 0);
}
