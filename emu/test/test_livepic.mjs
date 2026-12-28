// The picture of a release is the scene at that release (docs/hle-gaps/4.3.md 4.3.69; the body of OM_EMU_MODEL: E143,
// E146, E147, whose release is S-TAKEPIC's native route):
//   livePictureSession  the live view on; three presets each taken by S1 and S2, a scene of the tests' own (testscene.mjs)
//                    by a touch release, their moving one by the 2 s self-timer. Each file on the card, read by the
//                    independent decoder, is the frame of the scene S-CARD kept for its own release, and that scene is the
//                    one set for it, at the capture's start (the self-timer's: 2 to 2.5 s after S2; the control: a
//                    frame of the scene at the press is another picture). As many scenes and captures are kept as releases
//                    ran. Controls: each file differs from every other release's frame, and none is black. Before the
//                    self-timer PLAY shows the picture just taken: the composite's IMG1 is nearer to its frame than to any
//                    other's
//   pictureEditSession  the size of a picture (H-PICSIZE) and playback's edits of it, below
//   standinViewSession  the size and S-PLAYVIEW's view under camapp 1, on any body
//   node emu/test/test_livepic.mjs    (OM_EMU_MODEL=E146 / E147 the three; another body the last alone)
import { fileURLToPath } from 'node:url';
import { showScene } from './testscene.mjs';

const PRESETS = ['chart', 'window', 'grey'], TOUCHED = 'still', TIMED = 'moving', MODE_DRIVE = 0, DRIVE_SELF_2S = 1;
// E147: the drive group's store id and its record of value 4 (MODE_DRIVE 1, MODE_SELF_TIMER 2; X, the body's descriptor)
const DRIVE_GROUP = 3265, SELF_2S_RECORD = [0, 0, 0, 1, 2];
const TFT = 2, VIEW_IMG = 1, VIEW_ALL = 0x3f;
// the mean luma error of a file against its own frame (the lab's JPEG keeps each 8 x 8 block's mean, jpeg.mjs; X: 1.2 to
// 6.2) and the least against another release's (X: 19.9 and more)
const NEAR = 8, FAR = 1.8;

// the mean absolute luma error of a decoded picture against a frame of its size, every 7th pixel of every 7th row
function lumaError(d, [w, h, rows]) {
  if (d.width !== w || d.height !== h) return Infinity;
  const c = d.components[0];
  let sum = 0, n = 0;
  for (let y = 3; y < h; y += 7) for (let x = 2; x < w; x += 7) { sum += Math.abs(c.samples[y * c.width + x] - rows[y][2 * x]); n++; }
  return sum / n;
}

async function open(options = {}) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', ...options }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  // an input as the Player runs it (a key's step, then S-SCENE's part of it)
  const run = (inp) => { const r = pl.run_input(inp); ca.pump(); return r; };
  const key = (id, action) => run({ type: 'key', id, action });
  const press = (id, ms = 900) => { key(id, 'down'); idle(100); key(id, 'up'); idle(ms); };
  // S1 held, then S2: the lab time S2 goes down at, in s
  const shot = (ms = 2000) => { key('s1', 'down'); idle(600); const t = lab.lab_time() / 1e9; key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(ms); return t; };
  return { MODEL, pl, s, lab, ca, idle, run, key, press, shot };
}

export async function livePictureSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { MODEL, pl, s, lab, ca, idle, run, key, press, shot } = await open();
  try {
    const scene = (change) => { run({ type: 'scene', change }); idle(300); }, own = (name) => { showScene(s, name); idle(300); };
    idle(1500);
    scene({ liveview: true });
    const want = [];                                                 // the scene set for each release
    for (const preset of PRESETS) { scene({ preset }); shot(); want.push(preset); }
    // a touch release: no S2 goes down
    own(TOUCHED);
    run({ type: 'touch', action: 'down', x: 300, y: 200 }); run({ type: 'touch', action: 'up', x: 300, y: 200 });
    idle(4000);
    want.push(`test-${TOUCHED}`);
    // PLAY: the last picture, on the composite's IMG1 alone (the lab's view mask), by the frame's own field
    const framesOf = () => ca.images.map((im) => s.picture_frame(ca.views.get(im.release) ?? null));
    press('play', 1500);
    lab.vsc.set_view(TFT, VIEW_IMG);
    const alone = lab.compose('tft', false, false), W = alone.header?.width, H = alone.header?.height, gui = s.status().gui_name;
    lab.vsc.set_view(TFT, VIEW_ALL);
    const shown = alone.status !== 'NONE' ? [] : framesOf().map(([w, h, rows]) => {
      const k = Math.min(W / w, H / h), x0 = (W - w * k) / 2, y0 = (H - h * k) / 2;
      let sum = 0, n = 0;
      for (let y = 4; y < h * k - 4; y += 5) for (let x = 4; x < w * k - 4; x += 5) { sum += Math.abs((alone.words[Math.floor(y0 + y) * W + Math.floor(x0 + x)] & 0xff) - rows[Math.floor(y / k)][2 * Math.floor(x / k)]); n++; }
      return sum / n;
    });
    ok(shown.length === want.length && shown.at(-1) < NEAR && Math.min(...shown.slice(0, -1)) > FAR * shown.at(-1),
      `${MODEL}: PLAY (${gui}, ${alone.status}): the view's luma error against each picture's frame ${shown.map((x) => x.toFixed(2))}, the last one's the least`);
    press('play', 1500);
    // the self-timer, a moving scene: the drive screen's last item but one (X, E143 and E146: MODE_DRIVE 1, the group's
    // value 34, the silent 2 s timer, 4.3.111); E147 has no drive key wired, so there the drive group's own setter with
    // its record of value 4, the mechanical one (as test_audio.mjs sets 30; after a release it needs more hooks than a
    // play's set has, X)
    own(TIMED);
    if (MODEL !== 'E147') {
      press('drive');
      s.dial_input('main', -1); idle(400); s.dial_input('main', -1); idle(400);
      press('ok');
    } else {
      const { PlaySession } = await import('../src/lab/play.mjs'), hooks = PlaySession.SET_HOOKS;
      PlaySession.SET_HOOKS = 40000;
      try { s.set_group(DRIVE_GROUP, SELF_2S_RECORD); } finally { PlaySession.SET_HOOKS = hooks; }
      idle(500);
    }
    const drive = lab.get(MODE_DRIVE), t0 = lab.lab_time() / 1e9;
    const s2 = shot(4500);
    want.push(`test-${TIMED}`);
    const images = ca.images, views = images.map((im) => ca.views.get(im.release) ?? null), timed = views.at(-1);
    ok([images.length, ca.release, ca.views.size, s.scene.captures.length].every((n) => n === want.length) && views.every((v, i) => v?.scene.preset === want[i]),
      `${MODEL}: ${images.length} pictures, ${ca.release} releases, ${ca.views.size} scenes kept, ${s.scene.captures.length} captures (want ${want.length} each), the scenes ${views.map((v) => v?.scene.preset)}, want ${want}`);
    ok(drive === DRIVE_SELF_2S && timed && timed.t - s2 >= 2 && timed.t - s2 < 2.5, `${MODEL}: the self-timer's drive ${drive}, its scene is that of the capture's start, ${timed && (timed.t - s2).toFixed(3)} s after S2`);
    const st = s.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
    const files = images.map((im) => decodeJpeg(vol.data(vol.find(im.file.path.slice(3).replaceAll('\\', '/')))));
    const frames = framesOf(), black = s.picture_frame(null);
    files.forEach((d, i) => {
      const own = lumaError(d, frames[i]), others = frames.map((f, k) => (k === i ? Infinity : lumaError(d, f))), dark = lumaError(d, black);
      ok(own < NEAR && Math.min(...others, dark) > FAR * own, `${MODEL}: picture ${i + 1} (${want[i]}): ${d.width} x ${d.height}, the luma error against its own scene ${own.toFixed(2)}, the least against another's ${Math.min(...others).toFixed(2)}, against black ${dark.toFixed(2)}`);
    });
    const early = timed && lumaError(files.at(-1), s.picture_frame({ ...timed, t: t0 }));
    ok(early > FAR * lumaError(files.at(-1), frames.at(-1)), `${MODEL}: the control: the self-timer's picture against its scene at the press ${early?.toFixed(2)}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

// H-PICSIZE (docs/hle-gaps/4.3.md 4.3.69) and what playback's edits make of it: a picture at Image Aspect 16:9 and one at
// 4:3, each its size in the firmware's list; then by keys, from the 4:3 one, JPEG Edit's Trim and Aspect each save a
// new file, a crop of the source; the 3:2 file Aspect made is refused by Aspect (the control; the 1620 x 1080 frame the
// colour check refuses is test_erase.mjs nativePlayEditSession's); Black & White last, whose size check passes: it
// saves the 3:2 picture as a fifth file, its luma the 3:2 one's, its chroma 128 (the edits' test: test_coloredit.mjs)
const IMAGE_ASPECT = 269, WIDE = 3, COLOR_CHECK = 0x518A6AE1, COLOR_CHECK_ANSWER = 0x518A6B49, SINGLE = /^SS_PLAY_SINGLE\/ID_ST_DISP_SIMPLE$/;
const PLAY_VIEW = [800, 600], PLAY_TAPS = [64, 34, -2];
export async function pictureEditSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { expectedView } = await import('./test_imgpipe.mjs');
  const { MODEL, pl, s, lab, ca, idle, run, press, shot } = await open({ device: 'tft' });
  const st = s.storage, m = lab.sim.m, gui = () => s.status().gui_name;
  const files = () => {
    const v = openVolume((lba, n) => st.card.read(lba, n));
    return v.list(v.find('DCIM/100OMSYS')).filter((e) => !e.dir && /JPG$/i.test(e.name)).map((e) => decodeJpeg(v.data(e)));
  };
  const sizes = (l) => l.map((d) => `${d.width}x${d.height}`).join(' ');
  // the mean luma error of a's middle against b read at (x0, y0) + (x, y) x k, and the least within `span` pixels
  const against = (a, b, x0, y0, k = 1) => {
    const p = a.components[0], q = b.components[0];
    let sum = 0, n = 0;
    for (let y = 20; y < a.height - 20; y += 7) for (let x = 20; x < a.width - 20; x += 7) {
      const X = Math.round(x0 + x * k), Y = Math.round(y0 + y * k);
      if (X >= 0 && Y >= 0 && X < b.width && Y < b.height) { sum += Math.abs(p.samples[y * p.width + x] - q.samples[Y * q.width + X]); n++; }
    }
    return sum / n;
  };
  const least = (a, b, x0, y0, k, span) => {
    let best = [Infinity];
    for (let y = y0 - span; y <= y0 + span; y++) for (let x = x0 - span; x <= x0 + span; x++) { const e = against(a, b, x, y, k); if (e < best[0]) best = [e, x, y]; }
    return best;
  };
  const colour = [], said = [], stderr = m.stderr;
  if (MODEL === 'E143') {
    lab.observe(COLOR_CHECK, (l, r) => colour.push([r.d0 & 0xFFFF, r.d1 & 0xFFFF, null]), 'test colour edit check');
    lab.observe(COLOR_CHECK_ANSWER, (l, r) => { if (colour.length) colour.at(-1)[2] = r.d2 & 0xFFFF; }, 'test colour edit check answer');
  }
  m.stderr = (x) => { said.push(String(x)); return stderr.call(m, x); };
  try {
    idle(1500);
    run({ type: 'scene', change: { liveview: true, preset: 'chart' } }); idle(300);
    press('info');     // out of the histogram's view: the aspect is written below, and its area follows by keys alone (4.9.8)
    s.set(IMAGE_ASPECT, WIDE); idle(300); shot();
    s.set(IMAGE_ASPECT, 1); idle(300); shot();
    let f = files();
    ok(sizes(f) === '1536x864 1600x1200' && pl.stand_ins_in_use().includes('H-PICSIZE'), `${MODEL}: the pictures at the image aspects 16:9 and 4:3: ${sizes(f)}`);
    // the field: the live view's own frame (the 4:3 sensor, 1440 x 1080) of the same scene, whole at 4:3, the top and
    // bottom cut at 16:9
    const live = ca.images.map((im) => { const v = ca.views.get(im.release), [w, h, rows] = s.picture_frame(v, s.lv_frame()); return { width: w, height: h, components: [{ width: w, samples: Uint8Array.from({ length: w * h }, (_, i) => rows[Math.floor(i / w)][2 * (i % w)]) }] }; });
    const wide = against(f[0], live[0], 0, 135, 1440 / 1536), four = against(f[1], live[1], 0, 0, 0.9), off = against(f[1], live[1], 90, 0, 0.9);
    ok(Math.max(wide, four) < NEAR && off > FAR * four, `${MODEL}: against the live view's frame: 16:9 ${wide.toFixed(2)}, 4:3 ${four.toFixed(2)}, the control 4:3 from 90 pixels right ${off.toFixed(2)}`);
    const source = f[1];
    press('play', 1500);
    // PLAY's view: the 4:3 picture between bars, 800 x 600 at x 50 of the panel's 900 x 600, by its bytes in the view
    // bank against the test's own computation (test_imgpipe.mjs expectedView; the taps X)
    const run1 = m.devices.imgpipe.last(), row = 2 * PLAY_VIEW[0], got = new Uint8Array(row * PLAY_VIEW[1]), view = expectedView(source, ...PLAY_VIEW, PLAY_TAPS).out;
    for (let y = 0; y < PLAY_VIEW[1]; y++) m.devices.bus.read(run1.dst + y * run1.pitch, got, y * row, row);
    const wrong = got.reduce((n, v, i) => n + (v !== view[i]), 0);
    ok(SINGLE.test(gui()) && JSON.stringify([run1.width, run1.height, run1.dst_width, run1.dst_height, run1.dst_x]) === JSON.stringify([1600, 1200, ...PLAY_VIEW, 50]) && wrong === 0, `${MODEL}: PLAY: ${gui()}, ${run1.width} x ${run1.height} to ${run1.dst_width} x ${run1.dst_height} at x ${run1.dst_x}, taps ${JSON.stringify(run1.taps)}; ${wrong} bytes differ from the test's own view`);
    const edit = (n, ...rest) => { for (const k of ['ok', 'ok', ...Array(n).fill('down'), 'ok', ...rest]) press(k, 1200); };
    // Trim: 1280 x 960 of the source, pixel for pixel (its frame's place 8 and 5 pixels off the middle, X)
    edit(2, 'ok', 'ok'); idle(3000);
    f = files();
    const trim = f.length === 3 ? least(f[2], source, 160, 120, 1, 10) : [Infinity], beside = f.length === 3 ? against(f[2], source, 100, 60) : 0;
    ok(SINGLE.test(gui()) && f[2]?.width === 1280 && f[2].height === 960 && trim[0] < 1 && beside > 5, `${MODEL}: Trim: ${gui()}, ${sizes(f)}; the least luma error ${trim[0].toFixed(2)} at ${trim.slice(1)}, the control 60 pixels off ${beside.toFixed(2)}`);
    // Aspect, 3:2, from the source again: its whole width, 1600 to 1584
    press('left', 1500);
    edit(3, 'ok', 'ok', 'ok'); idle(3000);
    f = files();
    const asp = f.length === 4 ? least(f[3], source, 0, 67, 1600 / 1584, 12) : [Infinity], aside = f.length === 4 ? against(f[3], source, 0, 7, 1600 / 1584) : 0;
    ok(SINGLE.test(gui()) && f[3]?.width === 1584 && f[3].height === 1056 && asp[0] < NEAR && aside > FAR * asp[0], `${MODEL}: Aspect: ${gui()}, ${sizes(f)}; the least luma error ${asp[0].toFixed(2)} at ${asp.slice(1)}, the control 60 rows off ${aside.toFixed(2)}`);
    // the control: the 3:2 picture on the screen now
    edit(3); idle(1000);
    ok(SINGLE.test(gui()) && files().length === 4, `${MODEL}: Aspect on the 3:2 picture: ${gui()} without its screen, ${files().length} files`);
    ok(!said.some((x) => /UNKNOWN/.test(x)), `${MODEL}: no bus error: ${said.filter((x) => /UNKNOWN/.test(x)).join(' ').slice(0, 200)}`);
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)} (${gui()})`); }
  if (!bad.length) {
    let stop = null;
    try { for (const k of ['ok', 'ok', 'down', 'down', 'down', 'down', 'ok', 'ok', 'ok']) press(k, 1200); idle(3000); } catch (e) { stop = e.message; }
    if (MODEL === 'E143') ok(JSON.stringify(colour[0]) === '[1584,1056,1]', `${MODEL}: Black & White's size check ${JSON.stringify(colour)} (1584 x 1056, the answer 1)`);
    const f = stop === null ? files() : [], bw = f[4], luma = bw ? against(bw, f[3], 0, 0) : Infinity, grey = bw?.components.slice(1).every((c) => c.samples.every((v) => v === 128));
    ok(f.length === 5 && bw.width === 1584 && bw.height === 1056 && luma < 1 && grey, `${MODEL}: Black & White: ${stop === null ? `${gui()}, ${sizes(f)}, luma error ${luma.toFixed(2)}, chroma ${grey ? 'all' : 'not all'} 128` : `the session stopped: ${stop.slice(0, 300)}`}`);
  }
  m.stderr = stderr;
  pl.close_session();
  return { checks, bad };
}

// camapp 1 (the other bodies' default; on E143 by the option): S-RELSEQ's release, REC_IMAGE's stand-in and S-PLAYVIEW:
// the file is 1600 x 1200, and PLAY's IMG1 is that frame between black bars, not the live view's 3:2 (the control), with
// Image Aspect at 16:9 by then: the picture has the whole display, and its area is the live view's again after PLAY
export async function standinViewSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  const { areaFns } = await import('../src/lab/lvarea.mjs');
  const { MODEL, pl, s, ca, idle, run, press, shot } = await open({ device: 'tft', camapp: '1' });
  try {
    idle(1500);
    run({ type: 'scene', change: { liveview: true, preset: 'chart' } }); idle(300);
    shot();
    const im = ca.images.at(-1), view = ca.views.get(im?.release), st = s.storage, v = openVolume((lba, n) => st.card.read(lba, n));
    const d = decodeJpeg(v.data(v.find(im.file.path.slice(3).replaceAll('\\', '/')))), e = view ? lumaError(d, s.picture_frame(view)) : Infinity;
    ok(d.width === 1600 && d.height === 1200 && e < NEAR && pl.stand_ins_in_use().includes('H-PICSIZE'), `${MODEL} camapp 1: the file ${d.width} x ${d.height}, the luma error against its scene ${e.toFixed(2)}`);
    const area = () => JSON.stringify([s.lv.geometry.size, s.lv.geometry.at]);
    s.set(areaFns(s.lab.image).aspect, WIDE); idle(300);
    const live = area();
    press('play', 1500);
    const held = area(), [W, H, words] = s.frame();                                   // with the few OSD pixels of the simple view
    const near = ([w, h, rows]) => {
      const { pixel = 1 } = s.lv.geometry, k = Math.min(W * pixel / w, H / h), kx = k / pixel, x0 = (W - w * kx) / 2, y0 = (H - h * k) / 2;   // (E129: 960 x 480 pixels of 3:2)
      let sum = 0, n = 0;
      for (let y = 4; y < H - 4; y += 5) for (let x = 4; x < W - 4; x += 5) {
        const X = Math.floor((x - x0) / kx), Y = Math.floor((y - y0) / k), want = X >= 0 && X < w && Y >= 0 && Y < h ? rows[Y][2 * X] : 0;
        sum += Math.abs((words[y * W + x] & 0xff) - want); n++;
      }
      return sum / n;
    };
    const own = near(s.picture_frame(view, im.size)), wide = near(s.picture_frame(view, [1620, 1080]));
    ok(own < 2 * NEAR && wide > FAR * own, `${MODEL} camapp 1: PLAY (${s.status().gui_name}, ${W} x ${H}): the luma error against the file's frame between bars ${own.toFixed(2)}, against the live view's frame ${wide.toFixed(2)}`);
    press('play', 1500);
    ok(held === JSON.stringify([[W, H], [0, 0]]) && held !== live && area() === live && s.playview_hold === false, `${MODEL} camapp 1: the live view's area ${live}, PLAY's ${held} of ${W} x ${H}, afterwards ${area()}`);
  } catch (e) { bad.push(`${MODEL} camapp 1: ${e.message.slice(0, 800)}`); }
  finally { pl.close_session(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const native = ['E143', 'E146', 'E147'].includes(process.env.OM_EMU_MODEL ?? 'E143'), none = { checks: 0, bad: [] };
  const r = native ? await livePictureSession() : none, e = native ? await pictureEditSession() : none, v = await standinViewSession();
  console.log(`the picture of a release: ${r.checks - r.bad.length}/${r.checks}; its size and playback's edits ${e.checks - e.bad.length}/${e.checks}; camapp 1's view ${v.checks - v.bad.length}/${v.checks}`);
  [...r.bad, ...e.bad, ...v.bad].forEach((x) => console.log('  ', x));
  process.exit(r.bad.length + e.bad.length + v.bad.length ? 1 : 0);
}
