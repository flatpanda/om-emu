// Playback under control camapp 3 on a body before the OM-1 (docs/model-survey.md finding 213; OM_EMU_MODEL, E144 and
// E139 in test.mjs): the play module's own tasks on the older pipeline block (src/dev/imgpipeold.mjs).
//   playCam3Session  three pictures of three scenes, then PLAY: the newest picture's file, decoded by the independent
//                    decoder and scaled by the test's own computation, is on the plane IMG1 shows, and the composite's
//                    pixels there are the plane's. The main dial's -1 detent (or INDEX_KEYS): SS_PLAY_INDEX, each cell of
//                    the page the thumbnail out of its own file, the plane the page, copied by the imgpro unit. The
//                    detent back, MENU and back, then Erase: the file is gone from the card, the other two are byte for
//                    byte what they were, and the view shows one of them. A shot and PLAY after it show the new picture.
//                    Controls: without the native play module PLAY has no picture, as before finding 213; on E139,
//                    without the end of the through image's scaling (H-REQEND), the frame is refused
//                    (IMG_EDGE_UNKNOWN). At the end the dial goes to MOVIE, where the live view's histogram is asked
//                    over an area larger than the plane (A-VSCHIST-7; MOVIE_DIAL)
//   playCam3Photos   a card with five files of the test's own under camera-like headers (web/photo.mjs), then a shot held
//                    turned each way where the body has the accelerometer (as the Exif Orientation in the file says), and
//                    playback through them all: 4:2:2 whose stream comes in parts (A-IMGPIPEOLD-8), 4:2:0
//                    (A-IMGPIPEOLD-9), 1023 x 683 and 1000 x 667 (A-IMGPIPEOLD-10), 4000 x 3000. Each view is the file's
//                    picture by the independent decoder, scaled and turned here, and its frame composes; the enlarged
//                    view opens and closes. INFO, twice round: the detail view opens with four runs of the VSC's
//                    histogram unit (Y, R, G, B; A-VSCHIST-4 and -6), whose bins are the ones counted here on the
//                    composite, and INFO goes on to the plain view. Control: a 4:4:4 file stops the session by name
//   playCam3Eye      the eye at the finder in playback, from the plain view and from INFO's: E148 keeps playback on the
//                    EVF; the other seven end it, with the shooting screen there, and take it up again on the monitor as
//                    the eye leaves, with the frame it had. PLAY in the finder shows the picture there. Control: without
//                    the rule for the application's own return (app-return-unheld) the switch stops the session
//   node emu/test/test_playcam3.mjs [--photos | --main | --eye]    (OM_EMU_MODEL=E139, or another of the thirteen)
import { fileURLToPath } from 'node:url';
import { cameraPhoto } from '../web/photo.mjs';
import { readExif } from '../refs/exif.mjs';
import { expectedView, picture, rows420 } from './test_imgpipe.mjs';
import { encodeJpeg, noisy } from './test_playphoto.mjs';
import { INDEX_KEYS, START_KEYS } from './test_playold.mjs';

const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', DETAIL = 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL', SHOOTING = 'SS_COMMON/ID_ST_CA_REQ_DISP', INDEX = 'SS_PLAY_INDEX/ID_ST_INDEX_DISPLAY', NONE = 'SS_PLAY_SINGLE/ID_ST_NO_PICTURE';
const VIEW_IMG = 1, VIEW_ALL = 0x3f, PRESETS = ['window', 'grey', 'chart'], THUMB = [160, 120];
// the bodies without a Delete key erase by the playback wizard, which OK opens (X)
const WIZARD_ERASE = ['E145', 'E129', 'E132'];
// the bodies whose menu decodes the firmware's own picture into the work buffer when it opens from playback (X)
const MENU_PICTURE = ['E144', 'E148', 'E139', 'E134'];
// the mode dial's MOVIE
const MOVIE_DIAL = { E144: 1, E137: 1, E139: 2, E134: 0, E125: 4 };
const USED = ['H-PLAYSTART', 'S-IMGPIPEOLD', 'A-IMGPIPEOLD-3', 'A-IMGPIPEOLD-5', 'A-IMGPRO-2', 'A-PWRDOM-1'], UNUSED = ['S-PLAYSEQ', 'S-PLAYCOMP', 'S-PLAYVIEW', 'S-IMGPIPE'];

// how: undefined, or a control: 'no-native' or 'no-reqend'
export async function playCam3Session(how) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { DEVICE } = await import('../src/lab/display.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', ...(how === 'no-native' ? { play_native: 'off' } : {}) }, env);
  const { channel } = DEVICE.tft, tag = `${MODEL}${how ? `, ${how}` : ''}`, J = JSON.stringify;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, { bus, imgpipeold: pipe, imgpro } = lab.sim.m.devices;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, after = 1200) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(after); };
    const gui = () => s.status().gui_name, reach = (name) => { for (let i = 0; i < 40 && gui() !== name; i++) idle(100); return gui() === name; };
    const shoot = (preset) => {
      s.scene_input({ preset }); idle(300);
      s.key('s1', 'down'); ca.pump(); idle(600); s.key('s2', 'down'); ca.pump(); idle(700); s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(2000);
    };
    // the card's pictures as the independent reader finds them: [name, bytes], oldest first
    const files = () => {
      const st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
      return [...new Set(ca.images.map((im) => im.file.path.slice(3).replaceAll('\\', '/')))].map((name) => { const f = vol.find(name); return f ? [name, Uint8Array.from(vol.data(f))] : null; }).filter(Boolean);
    };
    const keys = INDEX_KEYS[MODEL], turn = (d) => { if (keys) press(keys[d < 0 ? 0 : 1], 1500); else { s.dial_input('main', d); idle(1500); } };
    const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    const differ = (a, b) => { let n = Math.abs(a.length - b.length); for (let i = 0; i < Math.min(a.length, b.length); i++) n += a[i] !== b[i]; return n; };
    const rows = (at, pitch, bytes, h) => { const o = new Uint8Array(bytes * h); for (let y = 0; y < h; y++) bus.read(at + y * pitch, o, y * bytes, bytes); return o; };
    const frame = () => {
      const e = lab.compose('tft', false, false);
      return { e, img: e.planes?.IMG1 ?? {}, refused: e.errors.find((x) => x.name === 'IMG_EDGE_UNKNOWN') ?? null };
    };
    // the picture on the display: the newest file run's destination against the file's own scaled picture, the plane
    // IMG1 shows, and the composite of that plane alone
    const shown = (file, what) => {
      const { e, img, refused } = frame(), run = pipe.log.findLast((r) => !r.memory && !r.alone && r.dst_width > THUMB[0]), pic = decodeJpeg(file);
      const want = run && expectedView(pic, run.dst_width, run.dst_height, run.taps).out;
      const n = run ? differ(rows(run.dst, run.pitch, 2 * run.dst_width, run.dst_height), want) : -1;
      ok(n === 0 && run.width === pic.width && run.height === pic.height, `${tag}, ${what}: the file's ${pic.width} x ${pic.height} picture scaled into the plane: ${n} bytes differ; ${J(run)}`);
      const inside = run && img.base <= run.dst && run.dst < img.base + img.stride * img.h;
      ok(e.status === 'NONE' && refused === null && img.result === 'drawn' && img.stride === run?.pitch && inside, `${tag}, ${what}: the frame composes with it (${e.status}, ${J(refused)}): ${J(img)}`);
      if (e.status !== 'NONE' || !inside) return;
      lab.vsc.set_view(channel, VIEW_IMG);
      const alone = lab.compose('tft', false, false);
      lab.vsc.set_view(channel, VIEW_ALL);
      const [x0, y0] = [((run.dst - img.base) % img.stride) / 2 + (img.x0 ?? 0), Math.floor((run.dst - img.base) / img.stride) + (img.y0 ?? 0)];
      let off = 0;
      for (let y = 0; y < run.dst_height; y++) for (let x = 0; x < run.dst_width; x++) {
        const o = 2 * (y * run.dst_width + x), pair = o & ~3;
        off += alone.words[(y + y0) * alone.header.width + x + x0] !== ((want[o] | want[pair + 1] << 8 | want[pair + 3] << 16) >>> 0);
      }
      ok(off === 0, `${tag}, ${what}: the composite's ${run.dst_width} x ${run.dst_height} pixels from ${x0}, ${y0} are the picture's (${off} differ)`);
    };
    idle(1500);
    for (const k of START_KEYS[MODEL] ?? []) press(k);          // (its date and time setting)
    s.scene_input({ liveview: true });
    if (how === 'no-reqend' && ca.play_native) ca.play_native.display_message = () => false;
    for (const p of how ? PRESETS.slice(2) : PRESETS) shoot(p);
    const before = files();
    press('play');
    if (how === 'no-native') {
      ok(before.length === 1 && reach(NONE) && pipe.runs === 0, `${tag}: PLAY finds no picture with one on the card: ${gui()}, ${before.length} on the card, ${pipe.runs} runs`);
      return { checks, bad };
    }
    if (how === 'no-reqend') {
      const { e, refused } = frame();
      ok(before.length === 1 && reach(SINGLE) && refused !== null, `${tag}: the frame is refused: ${gui()}, ${J(refused)}, ${e.status}`);
      return { checks, bad };
    }
    ok(before.length === 3 && reach(SINGLE) && ca.card_images() === 3, `${tag}: three pictures and PLAY: ${before.map((f) => f[0])}, ${gui()}`);
    shown(before[2][1], 'PLAY');
    // the index view
    const runs = pipe.runs, copied = imgpro.log.length;
    turn(-1);
    const at = reach(INDEX), { e, img, refused } = frame();
    ok(at && e.status === 'NONE' && refused === null && img.result === 'drawn', `${tag}: the index view opens (${gui()}) and its frame composes (${e.status}, ${J(refused)}): ${J(img)}`);
    const copy = imgpro.log.slice(copied).findLast((r) => r.mode === 1 && r.dst === img.base);
    const plane = copy ? rows(copy.dst, copy.pitch, copy.bytes, copy.rows) : null;
    ok(copy && copy.pitch === img.stride && equal(plane, rows(copy.src, copy.src_pitch, copy.bytes, copy.rows)), `${tag}: the plane is the page, copied: ${J(copy)}`);
    const thumb = (f) => { for (let i = 2; i + 3 < f.length; i++) if (f[i] === 0xff && f[i + 1] === 0xd8 && f[i + 2] === 0xff) { const d = decodeJpeg(f.subarray(i)); if (d.width === THUMB[0] && d.height === THUMB[1]) return d; } return null; };
    const small = before.map((f) => thumb(f[1])), found = small.map(() => 0);
    const cells = pipe.log.filter((r) => r.n > runs && r.memory && r.width === THUMB[0] && r.height === THUMB[1] && r.taps[1]);
    for (const r of cells) {
      const got = rows(r.dst, r.pitch, 2 * r.dst_width, r.dst_height);
      small.forEach((t, k) => { if (t && equal(got, expectedView(t, r.dst_width, r.dst_height, r.taps).out)) found[k] += 1; });
    }
    ok(small.every(Boolean) && cells.length >= 3 && found.every((n) => n > 0), `${tag}: each picture's thumbnail out of its own file is in a cell: ${found} of ${cells.length} runs`);
    // the cells on the shown plane: the thumbnail's rows, each found where its run's column says
    const onPlane = cells.filter((r) => {
      const got = rows(r.dst, r.pitch, 2 * r.dst_width, r.dst_height), x = r.dst - copy.src;
      if (x < 0) return false;
      const px = x % copy.src_pitch, py = Math.floor(x / copy.src_pitch);
      return px + 2 * r.dst_width <= copy.bytes && py + r.dst_height <= copy.rows && got.subarray(0, 2 * r.dst_width).every((v, i) => v === plane[py * copy.bytes + px + i]);
    });
    ok(onPlane.length >= 3, `${tag}: the plane shows ${onPlane.length} of the cells`);
    turn(1);
    ok(reach(SINGLE), `${tag}: and closes: ${gui()}`);
    shown(before[2][1], 'after the index view');
    // MENU (MENU_PICTURE)
    const alone = pipe.alone_runs;
    press('menu');
    const menu = gui();
    ok(/^SS_MENU/.test(menu) && pipe.alone_runs === alone + (MENU_PICTURE.includes(MODEL) ? 1 : 0) && lab.compose('tft', false, false).status === 'NONE', `${tag}: MENU from playback: ${menu}, ${pipe.alone_runs - alone} decode into the work buffer`);
    press('menu');
    if (!/^SS_PLAY_SINGLE/.test(gui())) press('play');
    ok(reach(SINGLE), `${tag}: back in playback: ${gui()}`);
    // Erase
    let dialog = null;
    for (const k of WIZARD_ERASE.includes(MODEL) ? ['ok', 'up', 'ok', 'up'] : ['delete', 'up']) { press(k); dialog ??= gui(); }
    press('ok', 2500);
    const after = files();
    ok(/WIZARD/.test(dialog) && reach(SINGLE) && after.length === 2 && ca.card_images() === 2, `${tag}: Erase (${dialog}): ${after.map((f) => f[0])}, ${ca.card_images()} counted, ${gui()}`);
    const vol = openVolume((lba, n) => s.storage.card.read(lba, n));
    let gone = null;
    try { gone = vol.find(before[2][0]); } catch { /* not there */ }
    ok(!gone && after.every((f, i) => f[0] === before[i][0] && equal(f[1], before[i][1])), `${tag}: ${before[2][0]} is off the card, the other two as they were`);
    const seen = pipe.log.findLast((r) => !r.memory && !r.alone && r.dst_width > THUMB[0]), next = after.findIndex((f) => { const p = decodeJpeg(f[1]); return equal(rows(seen.dst, seen.pitch, 2 * seen.dst_width, seen.dst_height), expectedView(p, seen.dst_width, seen.dst_height, seen.taps).out); });
    ok(next >= 0, `${tag}: the view shows one of the two left: ${next}`);
    if (next >= 0) shown(after[next][1], 'after Erase');
    // a shot after playback, and PLAY again
    press('play');
    shoot('window');
    const last = files();
    press('play');
    ok(last.length === 3 && reach(SINGLE), `${tag}: a shot after playback: ${last.map((f) => f[0])}, PLAY ${gui()}`);
    shown(last.at(-1)[1], 'the shot after playback');
    const used = pl.stand_ins_in_use(), ends = FACTS[MODEL]['play_rows'] !== undefined;
    ok(USED.every((x) => used.includes(x)) && !UNUSED.some((x) => used.includes(x)) && used.includes('H-REQEND') === ends,
      `${tag}: the stand-ins: missing ${USED.filter((x) => !used.includes(x))}, not to be there ${UNUSED.filter((x) => used.includes(x))}, H-REQEND ${used.includes('H-REQEND')} (${ends})`);
    // the dial to MOVIE, whose live view the firmware measures over 16:9 while the lab's plane stays 4:3 (A-VSCHIST-7)
    if (how === undefined && MOVIE_DIAL[MODEL] !== undefined) {
      press('play');
      const was = lab.sim.m.devices.vsc.histMeasured();
      s.scene_input({ preset: 'chart' }); idle(300);
      s.switch_input('mode_dial', MOVIE_DIAL[MODEL]); ca.pump(); idle(3000);
      const runs = lab.sim.m.devices.vsc.histMeasured() - was;
      ok(/^SS_COMMON/.test(gui()) && runs > 20 && pl.stand_ins_in_use().includes('A-VSCHIST-7'), `${tag}: the dial at MOVIE: ${gui()}, ${runs} histograms, A-VSCHIST-7 ${pl.stand_ins_in_use().includes('A-VSCHIST-7')}`);
    }
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 900)}`); }
  finally { try { pl.close_session(); } catch { /* closed */ } }
  return { checks, bad };
}

const DATE = '2026:12:28 10:20:30';
// the turn that makes a file upright, by its Orientation: the output's direction (imgpipe.mjs's 1 a quarter clockwise, 2
// counterclockwise, 3 a half)
const UPRIGHT = { 1: 0, 6: 1, 8: 2, 3: 3 }, ROLLS = [90, -90, 180];
export async function playCam3Photos() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { DEVICE, ycc_to_rgb } = await import('../src/lab/display.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { formatCard } = await import('../host/card.mjs');
  const { cardPut } = await import('../src/lab/cardfs.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const J = JSON.stringify, tag = `${MODEL}, photos`, photo = (w, h, hv, q, pic = picture(w, h)) => cameraPhoto(encodeJpeg(w, h, pic, hv, q), { date: DATE }).bytes;
  // (the 4:4:4 one behind the header of a 4:2:0 one of its size)
  const wrong = photo(480, 360, [2, 2], 12), app1 = 4 + (wrong[4] << 8 | wrong[5]), full = encodeJpeg(480, 360, picture(480, 360), [1, 1], 12);
  const put = [Uint8Array.from([...wrong.subarray(0, app1), ...full.subarray(2)]), photo(960, 720, [2, 2], 4), photo(1023, 683, [2, 2], 4), photo(1000, 667, [2, 1], 4), photo(4000, 3000, [2, 2], 40), photo(1080, 720, [2, 1], 5, noisy(1080, 720, 40))];
  const { card } = await formatCard();
  cardPut(card, put.map((bytes, i) => ({ path: `DCIM/100OMSYS/P101000${i + 1}.JPG`, bytes })));
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3' }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp, { bus, imgpipeold: pipe, vsc } = lab.sim.m.devices, { channel } = DEVICE.tft, pm = ca.play_native;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (k, after = 1500) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(after); };
    const gui = () => s.status().gui_name, reach = (name) => { for (let i = 0; i < 40 && gui() !== name; i++) idle(100); return gui() === name; };
    const alone = () => { lab.vsc.set_view(channel, VIEW_IMG); const e = lab.compose('tft', false, false); lab.vsc.set_view(channel, VIEW_ALL); return e; };
    const rows = (r) => { const [w, h] = [r.dst_width, r.dst_height], o = new Uint8Array(2 * w * h); for (let y = 0; y < h; y++) bus.read(r.dst + y * r.pitch, o, 2 * w * y, 2 * w); return o; };
    // the picture turned (dir as UPRIGHT gives it), a pair's chroma that of the pair its even pixel comes from
    const turned = (out, w, h, dir) => {
      if (!dir) return out;
      const [tw, th] = dir === 3 ? [w, h] : [h, w], o = new Uint8Array(out.length);
      for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
        const [sx, sy] = dir === 1 ? [y, h - 1 - x] : dir === 2 ? [w - 1 - y, x] : [w - 1 - x, h - 1 - y], q = 2 * (y * tw + x), pair = 2 * (sy * w + (sx & ~1));
        o[q] = out[2 * (sy * w + sx)];
        if (!(x & 1)) { o[q + 1] = out[pair + 1]; o[q + 3] = out[pair + 3]; }
      }
      return o;
    };
    // the size the driver names: a column or a row may be left out (X: 1000 x 667 as 1000 x 666)
    const cut = (pic, w, h) => ({ ...pic, width: w, height: h, components: pic.components.map((c, i) => { const cw = i ? (w + 1) >> 1 : w; return { ...c, width: cw, height: h, samples: Uint8Array.from({ length: cw * h }, (_, k) => c.samples[Math.floor(k / cw) * c.width + k % cw]) }; }) });
    const view = (file, what) => {
      for (let i = 0; i < 60 && pipe.busy(); i++) idle(100);
      const r = pipe.log.findLast((x) => !x.memory && !x.alone && x.dst_width > THUMB[0]), raw = decodeJpeg(file), as = raw.components[0].v === 2 ? rows420(raw) : raw, dir = UPRIGHT[readExif(file).ifd0.get(0x112)];
      const near = r && raw.width - r.width >= 0 && raw.width - r.width <= 1 && raw.height - r.height >= 0 && raw.height - r.height <= 1 && r.bytes === file.length;
      const want = near && turned(expectedView(cut(as, r.width, r.height), r.dst_width, r.dst_height, r.taps, r.reduction ?? null, false, null, r.reduction ? [0, 0] : [r.width & 1, r.height & 1]).out, r.dst_width, r.dst_height, dir);
      // (a turned one is decoded upright as it lies in the file, then copied into the frame with the turn: X)
      const last = dir ? pipe.log.findLast((x) => x.turn && x.dst_width > THUMB[0]) : r, size = r && dir % 3 ? [r.dst_height, r.dst_width] : [r?.dst_width, r?.dst_height], chain = !dir || (last?.n > r?.n && last.memory && last.src === r.dst && last.dst_width === size[0] && last.dst_height === size[1]);
      const got = near && chain ? rows(last) : null, off = got ? got.reduce((n, b, i) => n + (b !== want[i]), 0) : -1, e = lab.compose('tft', false, false), refused = e.errors.find((x) => x.name === 'IMG_EDGE_UNKNOWN') ?? null;
      ok(off === 0 && (last.turn ?? 0) === dir, `${tag}, ${what}: ${raw.width} x ${raw.height}, Orientation's turn ${dir}: ${off} bytes of the view differ; ${J(r)}${dir ? `, then ${J(last)}` : ''}`);
      ok(e.status === 'NONE' && refused === null && e.planes?.IMG1?.result === 'drawn', `${tag}, ${what}: the frame composes: ${e.status}, ${J(refused)}`);
      return r;
    };
    // INFO's four runs (E144 makes them twice): each run's words and bins as the unit ends it, and the picture it counted
    const runs = [], end = vsc.histEnd;
    vsc.histEnd = function (c) {
      end.call(this, c);
      const m = this.ch[c].m, at = (o) => m[o / 4];
      runs.push({ bins: this.histBins(c)?.bins, h2: at(0x248), h3: at(0x24c), a1: at(0x0ec), a2: at(0x0f0), a3: at(0x0f4), ox: at(0x0f8) >>> 16, oy: at(0x0fc) >>> 16 });
    };
    const info = (what) => {
      const n = runs.length;
      press('info', 2000);
      const got = runs.slice(n), e = alone(), W = e.header.width, comps = got.map((r) => r.h2 >>> 24 & 3);
      const same = got.map((r) => {
        const count = [32, 64, 128][r.h2 & 3], x0 = (r.a1 >>> 16) - r.ox, y0 = (r.a2 >>> 16) - r.oy, bins = new Array(count).fill(0), c = r.h2 >>> 24 & 3;
        for (let y = y0; y < y0 + r.a3; y++) for (let x = x0; x < x0 + (r.a1 & 0xffff); x++) { const w = e.words[y * W + x], v = c ? ycc_to_rgb(w)[c - 1] : w & 0xff; bins[v * count >> 8] += 1; }
        return r.bins?.length === count && r.bins.some((v) => v > 0) && bins.every((v, i) => Math.min(r.h3 >>> 16, Math.floor(v * (r.h3 & 0xffff) / 131072)) === r.bins[i]);
      });
      ok(reach(DETAIL) && comps.length >= 4 && comps.every((c, i) => c === i % 4) && comps.length % 4 === 0 && same.every(Boolean), `${tag}, ${what}: INFO: ${gui()}, runs of ${comps}, their bins the picture's: ${same}`);
      let on = gui();
      for (let k = 0; k < 4 && on !== SINGLE; k++) { press('info'); on = gui(); }
      ok(on === SINGLE, `${tag}, ${what}: INFO goes on to the plain view: ${on}`);
    };
    const enlarge = (what) => {
      const n = pipe.log.length, key = INDEX_KEYS[MODEL]?.[1];
      if (key) press(key); else { s.dial_input('main', 1); idle(1500); }
      const at = gui(), e = lab.compose('tft', false, false), made = pipe.log.slice(n).length;
      if (key) { press('play'); press('play'); } else { s.dial_input('main', -1); idle(1500); }
      ok(/ZOOM|ENLARGE/.test(at) && made > 0 && e.status === 'NONE' && reach(SINGLE), `${tag}, ${what}: the enlarged view: ${at}, ${made} runs, ${e.status}, back at ${gui()}`);
      return !key;
    };
    idle(1500);
    for (const k of START_KEYS[MODEL] ?? []) press(k, 1200);
    // the shots, the camera held turned (H-TESTFRAME is not needed: the scene's chart has no symmetry)
    const files = [...put];
    if (s.acc) for (const roll of ROLLS) {
      s.scene_input({ liveview: true, preset: 'chart' });
      s.tilt_input(roll, 0); idle(300);
      s.key('s1', 'down'); ca.pump(); idle(600); s.key('s2', 'down'); ca.pump(); idle(700); s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(2000);
      const vol = openVolume((l, n) => s.storage.card.read(l, n)), f = vol.find(ca.images.at(-1).file.path.slice(3).replaceAll('\\', '/'));
      files.push(Uint8Array.from(vol.data(f)));
    }
    if (s.acc) { s.tilt_input(0, 0); idle(300); }
    const shots = files.slice(put.length).map((f) => UPRIGHT[readExif(f).ifd0.get(0x112)]);
    ok(shots.length === (s.acc ? 3 : 0) && new Set(shots).size === shots.length && !shots.includes(0), `${tag}: the turned shots' Orientations ask for the turns ${shots}`);
    press('play');
    let first = true;
    for (let k = files.length - 1; k > 0; k--) {
      if (!first) press('left');
      first = false;
      const what = k < put.length ? `file ${k + 1}` : `the shot at roll ${ROLLS[k - put.length]}`;
      ok(reach(SINGLE), `${tag}, ${what}: ${gui()}`);
      const r = view(files[k], what);
      if (k === put.length - 1) { info(what); info(`${what}, again`); ok(r.stops > 1, `${tag}, ${what}: its ${files[k].length} bytes in parts: ${r.stops} stops`); }
      if (k === files.length - 1 || k === 2 || k === 4) enlarge(what);
      // (4000 x 3000: INFO reads it into the edit pool, which E125 names by another kind of partition)
      if (k === 4) info(what);
    }
    const used = pl.stand_ins_in_use(), want = ['A-IMGPIPEOLD-4', 'A-IMGPIPEOLD-8', 'A-IMGPIPEOLD-9', 'A-IMGPIPEOLD-10', 'A-VSCHIST-1', 'A-VSCHIST-4', 'A-VSCHIST-6', ...(s.acc ? ['A-IMGPIPEOLD-7'] : [])];
    ok(want.every((x) => used.includes(x)) && !used.includes('S-HISTWAIT') && (s.acc || !used.includes('A-IMGPIPEOLD-7')), `${tag}: the stand-ins: missing ${want.filter((x) => !used.includes(x))}`);
    let stop = '';
    try { press('left'); idle(2000); } catch (e) { stop = e.message; }
    ok(/sampling 1x1,1x1,1x1 is not 4:2:2|\+0x28c8 .*not this program's/.test(stop), `${tag}: the control, a 4:4:4 file, stops by name: ${stop ? stop.slice(0, 600) : gui()}`);
    ok(pm !== undefined, `${tag}: the play module is native`);
  } catch (e) { bad.push(`${tag}: ${String(e?.stack ?? e).slice(0, 1200)}`); }
  finally { try { pl.close_session(); } catch { /* stopped */ } }
  return { checks, bad };
}

// the bodies with an EVF whose switch runs under camapp 3 (the E118 family's is refused by name, the TGs have none); on
// E148 playback goes on in the finder
export const PLAYCAM3_EYE = ['E144', 'E139', 'E134', 'E137', 'E140', 'E125', 'E130', 'E148'];
export async function playCam3Eye(how) {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', ...(how ? { x_mutant: how } : {}) }, env);
  const tag = `${MODEL}, the eye${how ? `, ${how}` : ''}`, J = JSON.stringify, stays = MODEL === 'E148', at = {};
  let stop = null;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (id, after = 1500) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(100); pl.run_input({ type: 'key', id, action: 'up' }); idle(after); };
    const step = (name, f) => { f(); const fr = s.frame('boundary'); at[name] = { gui: s.status().gui_name, device: s.device, sha: createHash('sha256').update(Uint32Array.from(fr[2])).digest('hex').slice(0, 16) }; };
    const eye = (value) => { pl.run_input({ type: 'switch', id: 'eye', value }); idle(1500); };
    idle(1500);
    for (const k of START_KEYS[MODEL] ?? []) press(k);
    pl.run_input({ type: 'scene', change: { liveview: true, preset: 'chart' } }); idle(300);
    pl.run_input({ type: 'key', id: 's1', action: 'down' }); idle(600); press('s2', 700); pl.run_input({ type: 'key', id: 's1', action: 'up' }); idle(2000);
    step('play', () => press('play'));
    step('evf', () => eye(1));
    if (!how) {
      step('tft', () => eye(0));
      step('info', () => press('info'));
      step('info evf', () => eye(1));
      step('info tft', () => eye(0));
      step('info evf again', () => eye(1));
      if (!stays) step('play evf', () => press('play'));
      step('play tft', () => eye(0));
      step('out', () => press('play'));
    }
  } catch (e) { stop = String(e?.message ?? e).slice(0, 700); }
  finally { try { pl.close_session(); } catch { /* stopped */ } }
  if (how) { ok(at.play?.gui === SINGLE && /module 9 read from/.test(stop ?? ''), `${tag}: the switch stops: ${stop} ${J(at)}`); return { checks, bad }; }
  const all = `${stop} ${J(at)}`, is = (l, gui, device) => l?.gui === gui && l.device === device, there = (l, gui) => is(l, stays ? gui : SHOOTING, 'evf');
  ok(stop === null && is(at.play, SINGLE, 'tft') && there(at.evf, SINGLE), `${tag}: at the finder in playback: ${all}`);
  ok(is(at.tft, SINGLE, 'tft') && at.tft.sha === at.play?.sha, `${tag}: and away, playback on the monitor with its frame: ${all}`);
  ok(is(at.info, DETAIL, 'tft') && there(at['info evf'], DETAIL) && is(at['info tft'], DETAIL, 'tft') && there(at['info evf again'], DETAIL), `${tag}: the same from INFO's view: ${all}`);
  ok((stays || is(at['play evf'], DETAIL, 'evf')) && is(at['play tft'], DETAIL, 'tft') && is(at.out, SHOOTING, 'tft'), `${tag}: PLAY in the finder, its picture on the monitor, and PLAY ends it: ${all}`);
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { MODEL } = await import('../src/fw/model.mjs'), { FACTS } = await import('../src/fw/ports.mjs');
  let fail = 0;
  const hows = [undefined, 'no-native', ...(FACTS[MODEL]?.play_rows !== undefined ? ['no-reqend'] : [])], only = (x) => !process.argv.some((a) => ['--photos', '--main', '--eye'].includes(a)) || process.argv.includes(x);
  if (only('--eye') && PLAYCAM3_EYE.includes(MODEL)) {
    for (const how of [undefined, ...(MODEL === 'E148' ? [] : ['app-return-unheld'])]) {
      const r = await playCam3Eye(how);
      console.log(`playback under camapp 3 (${MODEL}, the eye${how ? `, control ${how}` : ''}): ${r.checks - r.bad.length}/${r.checks}`);
      r.bad.forEach((x) => console.log('  ', x));
      fail += r.bad.length;
    }
  }
  for (const how of [...(only('--main') ? hows : []), ...(only('--photos') ? ['photos'] : [])]) {
    const r = how === 'photos' ? await playCam3Photos() : await playCam3Session(how);
    console.log(`playback under camapp 3 (${MODEL}${how === 'photos' ? ', photos and turned shots' : how ? `, control ${how}` : ''}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    fail += r.bad.length;
  }
  process.exit(fail ? 1 : 0);
}
