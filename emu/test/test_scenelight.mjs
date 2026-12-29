// The scene's light with a colour and the camera's own white balance of it (src/lab/scenelight.mjs S-SCENEWB,
// A-SCENELIGHT-1, A-SCENELIGHT-2, H-IMGPRECON; src/lab/scene.mjs; docs/hle-gaps/4.3.md 4.3.117)
//   slUnits     (firmware-free) the scene's option; a picture balanced for its light is the one without a light, one
//               with too little gain for blue is yellow; the sensor's signal: a grey's level at the metered exposure,
//               its colour
//   slRule      the evaluation's scale and tables, read by rule (rawframe.mjs thumbScale), and its refusals
//   slAuto      auto white balance: a grey scene without a light, under 2850 K, under 7500 K, without one again: the
//               gains in the shot's record go the right way, and the file's cast is a fraction of the control's
//   slTouch     one-touch white balance, the button held at the release: no file, the measured temperature on the
//               display, OK stores it, and the next picture has the gains the camera itself has for that light and no
//               cast; under another light those gains stay. A scene without a light measures as daylight
//   slControl   the mutant no-scenewb, the lab as it was: the gains of a neutral scene under 2850 K and the cast of it;
//               a one-touch measurement that the firmware refuses
//   slFiles     the same light in the files that are drawn on their own: a picture with all its detail (--jpeg full) and
//               the .ORF beside it, developed with its own gains, both with the stored daylight under 2850 K
//   slRoutes    the light on the other ways to a picture, ROUTES below: the file has the cast its kept view has, neutral
//               without a light and in one session; a handheld High Res Shot has none in either
//   slStale     TAKE gives a shot's record again: LIVE TIME, a handheld High Res Shot and a picture without the live view
//               behind stills under 2850 K leave those stills' gains, and no evaluation is filled from their scene
//   node emu/test/test_scenelight.mjs [units|rule|auto|touch|files|control|routes|stale] [ROUTE...]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { applySceneChange, defaultScene, renderFrame, sensorLight, MID_GREY } from '../src/lab/scene.mjs';
import { sensorLight as sensorRows } from '../src/lab/hiresscene.mjs';
import { thumbScale } from '../src/lab/rawframe.mjs';
import { disasm } from '../src/lab/hle.mjs';
import { stackScene } from './test_focusbkt.mjs';
import { screenTexts } from '../src/lab/menuwalk.mjs';
import { openVolume } from '../refs/volume.mjs';
import { decodeJpeg } from '../refs/jpeg.mjs';
import { readOrf, quadsOf } from '../refs/orf.mjs';

const TUNGSTEN = 2850, SHADE = 7500, DAYLIGHT = 5500, WB_KEY = 47, ONE_TOUCH = 84;   // (E147 has no front button: +/- with its setting for stills, as test_preview.mjs)
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const J = JSON.stringify, near = (a, b, part) => Math.abs(a - b) <= part * Math.abs(b);
// the mean Cb and Cr of a frame's rows (Y Cb Y Cr) from 128
const castOfRows = (rows) => { let cb = 0, cr = 0, n = 0; for (const r of rows) for (let i = 0; i < r.length; i += 4, n++) { cb += r[i + 1]; cr += r[i + 3]; } return [cb / n - 128, cr / n - 128]; };

export function slUnits() {
  const t = tester(), { ok } = t, base = applySceneChange(defaultScene(), { preset: 'grey', noise: 'off' });
  const K = (v) => applySceneChange(base, { light: v }).light;
  ok(K('2850K') === 2850 && K(2850) === 2850 && K('7500') === 7500 && !Object.hasOwn(base, 'light') && !Object.hasOwn(applySceneChange(applySceneChange(base, { light: 2850 }), { light: 'neutral' }), 'light'), 'the option: 2850K, 2850, neutral; none by default');
  for (const v of ['warm', 1000, '20000K', '-3000', null]) { let threw = ''; try { K(v); } catch (e) { threw = e.message; } ok(/light/.test(threw), `light=${v} is refused: ${threw}`); }
  const draw = (light, scene = base) => renderFrame(scene, 64, 48, 0, 0, 2, null, null, light)[2].map((r) => r.slice()), same = (a, b) => a.every((r, y) => r.every((v, i) => v === b[y][i]));
  const signal = [0.8, 0.25], flash = [0.5, 0.5], plain = draw(null), chart = applySceneChange(base, { preset: 'chart' });
  ok(same(draw({ ambient: signal, flash, gains: [1.25, 4] }), plain) && same(draw({ ambient: signal, flash, gains: [1.25, 4] }, chart), draw(null, chart)), 'balanced for its light: the picture without a light');
  ok(same(draw({ ambient: signal, flash, gains: null }), plain), 'before the gains are found: no cast');
  const [cb, cr] = castOfRows(draw({ ambient: signal, flash, gains: [2, 2] }));
  ok(cb < -10 && cr > 5, `under a neutral light's gains: yellow and red: ${cb.toFixed(1)} ${cr.toFixed(1)}`);
  const [sb, sr] = castOfRows(sensorRows({ scene: base, t: 0, window: null, frame_no: 1, light: { ambient: signal, flash, gains: [2, 2] } }, { full: 64, high: 48, w: 64, h: 48 }, [0, 0]));
  ok(Math.abs(sb - cb) < 0.5 && Math.abs(sr - cr) < 0.5, `the drawing at the sensor's own pixels has the same cast: ${sb.toFixed(1)} ${sr.toFixed(1)}`);
  const [bb, br] = castOfRows(draw({ ambient: signal, flash, gains: [1, 5] }));
  ok(bb > 1 && br < -1, `over-corrected: blue: ${bb.toFixed(1)} ${br.toFixed(1)}`);
  const L = sensorLight({ scene: base, t: 0, window: null, light: { ambient: signal, flash, gains: null } }, 20, 14), mid = L.G[7 * 20 + 10];
  ok(near(mid, MID_GREY, 0.02) && near(L.R[150] / L.G[150], signal[0], 1e-5) && near(L.B[150] / L.G[150], signal[1], 1e-5), `the sensor's signal of a metered grey: ${mid}, ${L.R[150] / L.G[150]}, ${L.B[150] / L.G[150]}`);
  return { checks: t.checks, bad: t.bad };
}

const part = async (f) => { const t = tester(); try { await f(t.ok); } catch (e) { t.checks++; t.bad.push(`stopped: ${e.stack.slice(0, 900)}`); } return { checks: t.checks, bad: t.bad }; };

export const slRule = () => part(async (ok) => {
  const { loadImage } = await import('../checks/lib/env.mjs'), { imageReader } = rule(loadImage()), T = thumbScale(imageReader());
  ok(!T.skip && T.sizes.length === 2 && T.tables.length === 2 && new Set(T.tables.flatMap((x) => Object.values(x))).size === 6, `the tables: ${J(T)}`);
  for (const [what, o] of [['size choice', 0], ['choice of a scale', null]]) {
    const gone = imageReader((b) => { if (o !== null) b[o] ^= 0xff; else b.fill(0xcb, 40); return b; });
    ok(new RegExp(`${what} has another form`).test(thumbScale(gone).skip ?? ''), `control: another ${what} is refused: ${thumbScale(gone).skip}`);
  }
});
// a reader of the image at its run-time addresses, as thumbScale takes one
function rule(image) { return { imageReader: (edit = (b) => b) => ({ read: (a, n) => { const o = disasm(a) - 0x50000000; return edit(Uint8Array.from(image.subarray(o, o + n))); } }) }; }

// a session on a grey scene indoors
async function start(mutant = null, more = {}) {
  const { open } = await import('./test_takeproxy.mjs'), x = await open({ ...(mutant ? { x_mutant: mutant } : {}), ...more }), { s, ca, lab, idle } = x;
  const card = s.storage.card, key = (k, d, ms) => { s.key(k, d); ca.pump(); idle(ms); };
  x.button = MODEL === 'E147' ? 'exp' : 'front1';
  if (x.button === 'exp') s.set(WB_KEY, ONE_TOUCH);
  x.scene = (change) => { x.pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey', ev: 5, ...change } }); ca.pump(); idle(400); };
  x.texts = () => screenTexts(lab.draw_log, s.frame('boundary')).map((v) => v.text).join('\n');
  // a picture: its gains, and its file's mean Cb and Cr
  x.shoot = () => {
    const n = x.files().length;
    x.release(300);
    const name = x.files()[n], v = openVolume((lba, k) => card.read(lba, k));
    if (!name || x.files().length !== n + 1) return { files: x.files().length - n };
    const c = decodeJpeg(v.data(v.find(`DCIM/100OMSYS/${name}`))).components.map((p) => p.samples.reduce((a, b) => a + b, 0) / p.samples.length);
    return { files: 1, gains: s.storage.rec.images.at(-1).wb.gains.slice(0, 4), cast: Math.hypot(c[1] - 128, c[2] - 128), cb: c[1] - 128, cr: c[2] - 128 };
  };
  x.measure = () => { const n = x.files().length; key(x.button, 'down', 500); key('s1', 'down', 500); key('s2', 'down', 700); key('s2', 'up', 300); key('s1', 'up', 300); key(x.button, 'up', 1500); return { files: x.files().length - n, texts: x.texts() }; };
  x.accept = () => { key('ok', 'down', 100); key('ok', 'up', 2000); };
  x.used = () => x.pl.stand_ins_in_use().filter((v) => /SCENEWB|SCENELIGHT|IMGPRECON/.test(v)).join(' ');
  x.of = (K) => { const [r, b] = s.scene_light.signal(K); return [128 / r, 128 / b]; };   // the camera's gains for K
  x.end = () => x.pl.close_session();
  idle(500);
  return x;
}

export const slAuto = () => part(async (ok) => {
  const x = await start();
  x.scene({});
  const plain = x.shoot(), before = x.used();
  x.scene({ light: '2850K' });
  const warm = x.shoot();
  x.scene({ light: SHADE });
  const cold = x.shoot();
  x.scene({ light: 'neutral' });
  const again = x.shoot(), [r, b] = [plain.gains[0], plain.gains[3]], [wr, wb] = [warm.gains[0], warm.gains[3]], tungsten = x.of(TUNGSTEN);
  ok(before === '' && plain.cast < 2 && x.used() === 'S-SCENEWB A-SCENELIGHT-1 A-SCENELIGHT-2', `without a light: none of the stand-ins, no cast: ${J([before, plain, x.used()])}`);
  ok(wr < 0.85 * r && wb > 1.25 * b && wr >= 0.98 * tungsten[0] && wb <= 1.02 * tungsten[1], `under 2850 K: less gain for red, more for blue, not past the light's own ${J(tungsten)}: ${J([plain.gains, warm.gains])}`);
  ok(warm.cast > 2 && warm.cast < 15 && warm.cb < 0 && warm.cr > 0, `under 2850 K: a little of the light's colour is left: ${J(warm)}`);
  ok(cold.gains[0] > 1.05 * r && cold.gains[3] < 0.95 * b && cold.cast < 6, `under 7500 K: the other way: ${J(cold)}`);
  ok(J(again.gains) === J(plain.gains) && again.cast < 2, `without a light again: as at first: ${J(again)}`);
  ok(x.s.scene_light.runs.every((v) => !v.one && v.tv > 0), `the evaluations: ${J(x.s.scene_light.runs)}`);
  x.end();
});

export const slTouch = () => part(async (ok) => {
  const x = await start();
  x.scene({});
  const day = x.measure();
  ok(day.files === 0 && /One Touch WB/.test(day.texts) && /5[4-6]00K/.test(day.texts) && !/extreme/.test(day.texts), `a scene without a light measures as daylight, no file: ${J(day)}`);
  x.accept();
  const first = x.shoot();
  ok(first.gains && near(first.gains[0], x.of(DAYLIGHT)[0], 0.03) && near(first.gains[3], x.of(DAYLIGHT)[1], 0.03), `and gives its gains: ${J([first, x.of(DAYLIGHT)])}`);
  x.scene({ light: TUNGSTEN });
  const off = x.shoot(), bulb = x.measure();
  ok(J(off.gains) === J(first.gains) && off.cast > 20, `the stored daylight under 2850 K: the same gains, the light's cast: ${J(off)}`);
  ok(bulb.files === 0 && /One Touch WB/.test(bulb.texts) && /2[89]00K/.test(bulb.texts), `measured under 2850 K: ${J(bulb)}`);
  x.accept();
  const [r, b] = x.of(TUNGSTEN), good = x.shoot();
  ok(good.gains && near(good.gains[0], r, 0.03) && near(good.gains[3], b, 0.03) && good.cast < 2, `the picture after it: the camera's gains for that light (${r.toFixed(0)}, ${b.toFixed(0)}), no cast: ${J(good)}`);
  ok(x.used() === 'S-SCENEWB A-SCENELIGHT-1 A-SCENELIGHT-2 H-IMGPRECON' && x.s.scene_light.runs.filter((v) => v.one).length === 2, `the stand-ins: ${x.used()}, ${J(x.s.scene_light.runs)}`);
  const asked = x.take.requests.filter((q) => q.name === 'IMG_PRECONE').map((q) => `${q.task} ${q.command} ${q.answer}`);
  ok(J(asked) === J(['TAKE_MAIN 1 native', 'TAKE_FUNC_CP 2 native', 'TAKE_MAIN 1 native', 'TAKE_FUNC_CP 2 native']), `the requests to IMG_PRECON: ${J(asked)}`);
  ok(x.main().every((v) => v === 0), `TAKE_MAIN is back in Idle: ${x.main()}`);
  x.end();
});

export const slFiles = () => part(async (ok) => {
  const { settingNames } = await import('../host/setnames.mjs'), x = await start(null, { jpeg: 'full' }), { s } = x;
  const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length, shown = (v) => 255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2);
  const shoot = () => {
    x.release(300);
    const v = openVolume((lba, k) => s.storage.card.read(lba, k)), last = (ext) => v.data(v.find(`DCIM/100OMSYS/${x.files().at(-1).replace('.JPG', ext)}`));
    const jpg = decodeJpeg(last('.JPG')), q = quadsOf(readOrf(last('.ORF'))), [r, g, b] = ['r', 'g', 'b'].map((k) => shown(mean(q[k])));
    return { width: jpg.width, jpg: jpg.components.slice(1).map((p) => mean(p.samples) - 128), orf: [-0.168736 * r - 0.331264 * g + 0.5 * b, 0.5 * r - 0.418688 * g - 0.081312 * b] };
  };
  x.scene({});
  x.measure(); x.accept();
  s.set_group(settingNames(MODEL).id('MODE_QUALITY'), [1, 1]); x.idle(300);
  const plain = shoot();
  x.scene({ light: TUNGSTEN });
  const warm = shoot(), used = x.pl.stand_ins_in_use();
  ok(plain.width > 4000 && used.includes('A-JPEGQ-1') && used.includes('S-ORFSCENE'), `both files are drawn at their own size: ${J(plain)}`);
  ok([...plain.jpg, ...plain.orf].every((v) => Math.abs(v) < 2), `no cast without a light: ${J(plain)}`);
  ok(Math.hypot(...warm.jpg) > 20 && warm.jpg[0] < 0 && warm.jpg.every((v, i) => Math.abs(v - warm.orf[i]) < 3), `the cast of 2850 K, the same in both: ${J(warm)}`);
  x.end();
});

export const slControl = () => part(async (ok) => {
  const x = await start('no-scenewb');
  x.scene({});
  const plain = x.shoot();
  x.scene({ light: TUNGSTEN });
  const warm = x.shoot(), one = x.measure();
  ok(J(warm.gains) === J(plain.gains) && warm.cast > 20, `the mutant no-scenewb: the evaluation sees a neutral scene, the whole cast stays: ${J([plain, warm])}`);
  ok(one.files === 0 && /extreme/.test(one.texts), `and a one-touch measurement of it is refused by the firmware: ${J(one)}`);
  x.end();
});

// the other ways to a picture: the settings by name and their values, the drive or the mode dial, the menu opened and
// closed where the application builds its sequence only then (4.3.78), lab ms with S2 down and after the keys, and what
// is known of the picture. presses: a multiple exposure's; own: the view holds the finished picture, so the file is
// compared with a still's cast too; again: the mode ends with its picture; none: no cast is drawn. dark: 4 s with a
// dark frame, whose exposure is drawn before the gains are found
const HOT = { hot_pixels: 'on' };
const ROUTES = {
  hdr: { set: { MODE_BRACKET_HDR: 30 }, hold: 1200 },
  nd: { set: { MODE_DIGITAL_ND_NUMBER: 1, MODE_DIGITAL_ND: 1 }, dial: 'S', menu: 2, own: true },
  multi: { set: { 267: 1, 266: 2 }, menu: 2, presses: 2, own: true, again: true },
  stack: { layers: true, set: { MODE_FOCUS_STACKING_ONOFF: 1, MODE_FOCUS_STACKING_NUMBER: 3 }, menu: 2, hold: 2500, after: 3000 },
  tripod: { set: { MODE_PIXSHIFT_SR_MENU: 1, MODE_QUALITY: 34 }, hold: 1500, after: 3000 },
  hot: { scene: HOT, own: true },
  dark: { scene: { ...HOT, ev: -1 }, set: { MODE_NR: 16 }, dial: 'S', tv: -512, after: 12000, own: true },
  hand: { set: { MODE_PIXSHIFT_SR_MENU: 2, MODE_QUALITY: 34 }, menu: 2, hold: 1500, after: 3000, none: true },
};
async function prepare(x, { set = {}, dial = null, menu = 0, tv = null }) {
  const { settingNames } = await import('../host/setnames.mjs'), { setRow } = await import('./test_highres.mjs'), { API_SET } = await import('../src/lab/menu.mjs'), { s, ca, idle } = x, ids = settingNames(MODEL);
  x.key = (k, d, ms) => { s.key(k, d); ca.pump(); idle(ms); };
  x.turn = (name) => { s.switch_input('mode_dial', s.status().mode_dial_positions.findIndex((p) => p.name === name)); ca.pump(); idle(1500); };
  if (dial) x.turn(dial);
  for (const [name, v] of Object.entries(set)) {                                 // (a group by its row; the rules of some read more than a step's budget)
    const id = Number(name) || ids.id(name), S = s.constructor, budget = S.SET_HOOKS;
    const type = x.lab.descriptor(id)?.type;
    if (type === undefined) {                                                      // (no list of values: the application's own setter)
      x.lab.call(API_SET, { d0: id, d1: v }, null, null, 50000000);
      s.settle(`test ${name}`);
      if (x.lab.get(id) !== v) throw new Error(`${name} is ${x.lab.get(id)}, not ${v}`);
      continue;
    }
    if (type === 6) { setRow(x, id, v); continue; }
    S.SET_HOOKS = 1000000;
    try { const q = s.step(`SET:${id}=${v}`); if (q?.ok === false) throw new Error(`${name}: ${q.error}`); } finally { S.SET_HOOKS = budget; }
    ca.pump(); idle(300);
  }
  for (let k = 0, by = 1; tv !== null && s16(x.lab.get(4)) !== tv; k++) {         // (the main dial, MODE_TV)
    const was = s16(x.lab.get(4));
    if (k > 70) throw new Error(`the dial does not reach the exposure time ${tv}: ${was}`);
    s.dial_input('main', by); ca.pump(); idle(150);
    if (Math.abs(s16(x.lab.get(4)) - tv) > Math.abs(was - tv)) by = -by;
  }
  for (let k = 0; k < menu; k++) { x.key('menu', 'down', 100); x.key('menu', 'up', 1500); }
}
// one picture of the route: its file's cast and its kept view's, [Cb, Cr] from 128
function take(x, { hold = 300, after = 2500, presses = 1 }) {
  const { s, ca } = x, n = ca.images.length;
  for (let k = 0; k < presses; k++) { x.key('s1', 'down', 700); x.key('s2', 'down', hold); x.key('s2', 'up', 0); x.key('s1', 'up', after); }
  if (ca.images.length === n) return { files: 0 };
  const im = ca.images.at(-1), card = s.storage.card, v = openVolume((lba, k) => card.read(lba, k)), view = ca.views.get(im.release);
  const c = decodeJpeg(v.data(v.find(im.file.path.replace(/^C:\\/, '').replaceAll('\\', '/')))).components.map((p) => p.samples.reduce((a, b) => a + b, 0) / p.samples.length);
  return { files: ca.images.length - n, file: [c[1] - 128, c[2] - 128], luma: c[0], view: view && castOfRows(s.picture_frame(view, [640, 480])[2]), gains: s.storage.rec.images.at(-1).wb.gains.slice(0, 4), lit: view?.light?.gains ?? null, kept: view };
}
const s16 = (v) => v << 16 >> 16;
const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

export const slRoutes = (only = Object.keys(ROUTES)) => part(async (ok) => {
  for (const name of only) {
    const R = ROUTES[name];
    const x = await start();
    let still = null, t = name;
    try {
      if (R.own) { x.scene({ ...R.scene, hot_pixels: 'off', light: TUNGSTEN }); await prepare(x, {}); still = take(x, {}); }
      for (const light of R.none ? [TUNGSTEN] : ['neutral', TUNGSTEN]) {
        t = `${name}, ${light === TUNGSTEN ? `${light} K` : 'without a light'}`;
        x.scene({ ...R.scene, light });
        // (the library refuses a stack of a scene without detail: 4.3.123)
        if (R.layers) { stackScene(await import('../src/lab/scene.mjs'), x.s.scene); x.idle(400); }
        if (light === 'neutral' || R.none || R.again) await prepare(x, light === 'neutral' || R.none ? R : { set: R.set, menu: R.menu });
        const p = take(x, R), lit = light === TUNGSTEN && !R.none;
        ok(p.files > 0 && apart(p.file, p.view) <= 1, `${t}: the file's cast is the view's: ${J({ ...p, kept: 0 })}`);
        if (p.files) ok(lit ? p.file[0] < -2 && p.file[1] > 2 : Math.hypot(...p.file) < 2, `${t}: ${lit ? 'yellow and red' : 'no cast'}: ${J({ ...p, kept: 0 })}`);
        // (the same colour: the cast by the brightness)
        if (p.files && lit) ok(p.gains[0] !== 128 && p.gains[3] !== 128, `${t}: the firmware's gains: ${p.gains}`);
        if (p.files && name === 'stack') { const m = x.s.storage.rec.stacks.at(-1); ok(m?.shots.length === 3 && !m.lost && !m.status, `${t}: the merge of the three frames is the library's: ${J(m && { shots: m.shots, lost: m.lost, status: m.status })}`); }
        if (p.files && R.own && lit) ok(apart(p.file.map((v) => v * still.luma / p.luma), still.file) <= 1, `${t}: as a still's: ${J([p, still].map((v) => ({ ...v, kept: 0 })))}`);
      }
    } catch (e) { ok(false, `${t}: ${e.stack.slice(0, 900)}`); } finally { try { x.end(); } catch { /* the session has stopped */ } }
  }
});

// what takes a shot's record after a still under a light
const LATER = {
  live: (x) => { const { s, ca, idle } = x, tap = (ms) => { x.key('s1', 'down', 500); x.key('s2', 'down', 200); x.key('s2', 'up', 0); x.key('s1', 'up', ms); }; x.turn('B'); s.dial_input('main', -1); ca.pump(); idle(1000); tap(1500); tap(8000); return ca.takepic_live === null; },
  hand: async (x) => { await prepare(x, ROUTES.hand); return take(x, ROUTES.hand).files === 1; },
  dark: (x) => { x.scene({ liveview: false, light: 'neutral' }); return take(x, {}).files === 1; },   // (no live view: no view of the scene)
};
export const slStale = () => part(async (ok) => {
  for (const [name, later] of Object.entries(LATER)) {
    const x = await start(), { s, ca } = x;
    try {
      x.scene({ light: TUNGSTEN });
      await prepare(x, {});
      const stills = [take(x, {}), take(x, {})], had = J(stills.map((v) => v.lit)), runs = s.scene_light.runs.length, n = ca.images.length, seen = [];
      // (the evaluations by their records; an address has one observer, S-SCENEWB's)
      const L = s.scene_light, fill = L.fill.bind(L);
      L.fill = (r) => { seen.push(x.lab.sim.u32((r.a0 >>> 0) + 4) >>> 0); return fill(r); };
      const kept = s.scene_light.runs.map((v) => v.record);
      x.scene({ light: 'neutral' });
      const done = await later(x);
      ok(done && ca.images.length === n + 1 && runs >= 2 && had !== '[null,null]', `${name}: two stills under 2850 K and one picture without a light: ${ca.images.length} ${runs} ${had}`);
      ok(seen.some((v) => kept.includes(v)), `${name}: the later picture's evaluation is of a record the stills had: ${seen.map((v) => v.toString(16))}, ${kept.map((v) => v.toString(16))}`);
      ok(s.scene_light.runs.length === runs, `${name}: no evaluation is filled from the stills' scene: ${J(s.scene_light.runs.slice(runs))}`);
      ok(J(stills.map((v) => v.kept.light.gains)) === had && apart(castOfRows(s.picture_frame(stills[1].kept, [640, 480])[2]), stills[1].file) <= 1, `${name}: the stills' views keep their gains: ${J(stills.map((v) => v.kept.light.gains))}, ${had}`);
    } catch (e) { ok(false, `${name}: ${e.stack.slice(0, 900)}`); } finally { try { x.end(); } catch { /* the session has stopped */ } }
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: slUnits, rule: slRule, auto: slAuto, touch: slTouch, files: slFiles, control: slControl, routes: () => slRoutes(ways.length ? ways : undefined), stale: slStale };
  const args = process.argv.slice(2), ways = args.filter((k) => ROUTES[k]), rest = args.filter((k) => !ROUTES[k]), which = rest.length ? rest : ways.length ? ['routes'] : Object.keys(parts);
  const none = which.find((k) => !parts[k]);
  if (none) { console.error(`test_scenelight.mjs: ${none}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which) {
    const r = await parts[k]();
    console.log(`the scene's light and the white balance on ${MODEL}, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
