// The picture of a release is the scene at that release (docs/hle-gaps/4.3.md 4.3.69; the body of OM_EMU_MODEL: E143,
// E146, E147, whose release is S-TAKEPIC's native route):
//   livePictureSession  the live view on; three presets each taken by S1 and S2, a fourth by a touch release, a moving
//                    scene by the 2 s self-timer. Each file on the card, read by the independent decoder, is the frame of
//                    the scene S-CARD kept for its own release, and that scene is the one set for it, at the capture's
//                    start (the self-timer's: 2 s and more after the press; the control: a frame of the scene at the
//                    press is another picture). As many scenes and captures are kept as releases ran. Controls: each file
//                    differs from every other release's frame, and none is black. Before the self-timer PLAY shows the
//                    picture just taken: the composite's IMG1 is nearer to its frame than to any other's
//   node emu/test/test_livepic.mjs    (OM_EMU_MODEL=E146 / E147 for the other bodies)
import { fileURLToPath } from 'node:url';

const PRESETS = ['chart', 'static', 'race'], TOUCHED = 'moving', TIMED = 'race', MODE_DRIVE = 0, DRIVE_SELF_2S = 1;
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
  const shot = (ms = 2000) => { key('s1', 'down'); idle(600); key('s2', 'down'); idle(700); key('s2', 'up'); key('s1', 'up'); idle(ms); };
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
    const scene = (change) => { run({ type: 'scene', change }); idle(300); };
    idle(1500);
    scene({ liveview: true });
    const want = [];                                                 // the scene set for each release
    for (const preset of PRESETS) { scene({ preset }); shot(); want.push(preset); }
    // a touch release: no S2 goes down
    scene({ preset: TOUCHED });
    run({ type: 'touch', action: 'down', x: 300, y: 200 }); run({ type: 'touch', action: 'up', x: 300, y: 200 });
    idle(4000);
    want.push(TOUCHED);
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
    // the self-timer, a moving scene: the drive screen's last item but one (X, E143 and E146: MODE_DRIVE 1); E147 has
    // no drive key wired, so there the drive group's own setter with its record of value 4 (as test_audio.mjs sets 30;
    // after a release it needs more hooks than a play's set has, X)
    scene({ preset: TIMED });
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
    shot(4500);
    want.push(TIMED);
    const images = ca.images, views = images.map((im) => ca.views.get(im.release) ?? null), timed = views.at(-1);
    ok([images.length, ca.release, ca.views.size, s.scene.captures.length].every((n) => n === want.length) && views.every((v, i) => v?.scene.preset === want[i]),
      `${MODEL}: ${images.length} pictures, ${ca.release} releases, ${ca.views.size} scenes kept, ${s.scene.captures.length} captures (want ${want.length} each), the scenes ${views.map((v) => v?.scene.preset)}, want ${want}`);
    ok(drive === DRIVE_SELF_2S && timed && timed.t - t0 > 2, `${MODEL}: the self-timer's drive ${drive}, its scene is that of the capture's start, ${timed && (timed.t - t0).toFixed(3)} s after S1`);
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await livePictureSession();
  console.log(`the picture of a release: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
