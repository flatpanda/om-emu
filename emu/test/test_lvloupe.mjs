// The part of the sensor the live view shows: magnify and the Digital Tele-converter (src/lab/lvarea.mjs magnifyWindow,
// teleWindow, src/fw/facts.mjs liveZoom; docs/hle-gaps/4.2.md 4.2.12):
//   lvLoupeUnits   (firmware-free) the renderer's window against the same part of a larger frame; a box in a window; the
//                  rule gives nothing for an image without its forms and refuses one with a form twice
//   magnifySession (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E143, E146 and E147, each in a process of
//                  its own): the edges of the chart's squares in the composed picture, before and at each step of magnify
//                  (the area's frame alone, 10x, 14x, the area moved right and down, out): their distance from the middle
//                  grows by the rate the screen prints, the edge in the middle moves by the area's own step, with the
//                  area's box in the corner of the screen. Negative control: the mutant lv-unzoomed, which ignores the
//                  area and its rate, leaves every edge where it was
//   edgeSession    (firmware) the same three bodies: the area moved to the lower right corner, at 14x, 10x and 3x and at
//                  Image Aspect 4:3, 3:2, 16:9 and 1:1: its middle is the application's (LIMITS), the part of the window
//                  H-REQ takes lies in the frame, no further from that middle than the frame's edge asks, and shows no
//                  row or column twice
//   aspectSession  (firmware) the same three bodies, at Image Aspect 4:3, 3:2, 16:9 and 1:1 (docs/hle-gaps/4.2.md 4.2.22):
//                  the enlarged picture fills the whole view of the TFT, of the EVF and of the HDMI output with the squares
//                  7 times as wide, the plain one the aspect ratio's rectangle, before and after; the
//                  Digital Tele-converter's keeps that rectangle, and a 16:9 file has its squares. Negative control: the
//                  mutant magnify-in-aspect, whose enlarged picture leaves the 1:1 view's sides black
//                  On E143 also under control camapp 1, where S-LVMAGNIFY answers for the shooting component
//                  (src/lab/lvmagnify.mjs; docs/model-survey.md finding 187): the same areas at every step as the
//                  component itself gives under camapp 3
//   magnifyRules   (the main blocks) facts.mjs liveZoom's magnify and liveMagnify on every body in unpacked/: one
//   answer
//                  each, the requests' ids and which bodies keep the area in settings pinned
//   standInSession (firmware) on the bodies without the component, OM_EMU_MODEL one of STAND_IN (bin/test.mjs runs
//   E118,
//                  E120, E122, E139, E144 and E148): the chart's edges at each step as in magnifySession, the way out
//                  by OK and by PLAY, the capability's state put back after each, and at Image Aspect 16:9 the same enlarged
//                  picture over the whole view. Negative control: the mutant
//                  no-lvmagnify, which leaves the requests to S-TRAACK: the screen says 10x and no edge moves. Then the
//                  button with the Digital Tele-converter's value (docs/hle-gaps/4.9.md 4.9.13): one press puts settings
//                  34 and 33 at 1 and 200 and the edges twice as far from the middle, a second one both as before.
//                  Negative control: the mutant tele-unzoomed: the settings change and no edge moves
//   teleSession    (firmware) the same three bodies: the converter on (2x) and off by a button, a shot with each: the
//                  chart's edges twice as far from the middle in the live view, in the rec view's frame and in the file's
//                  JPEG, decoded; the file's Exif keeps 5184 x 3888 and says DigitalZoomRatio 200 / 100; off, both as
//                  before. Magnified, the picture is the same with the converter on and off, and a shot from there is not
//                  magnified. Negative control: the mutant tele-unzoomed, which ignores the ratio
//   node emu/test/test_lvloupe.mjs [--units] [--rules] [--session | --magnify | --edge | --aspect | --tele] [--stand-in]
//                  (OM_EMU_MODEL=E143, E146 or E147 for a session, one of STAND_IN for --stand-in)
const J = JSON.stringify;

export async function lvLoupeUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const SC = await import('../src/lab/scene.mjs');
  const { inWindow, teleWindow, magnifyWindow } = await import('../src/lab/lvarea.mjs');
  const { liveZoom, liveMagnify } = await import('../src/fw/facts.mjs');
  const { magnifyStep } = await import('../src/lab/lvmagnify.mjs');
  // the window's frame is the same part of a frame twice as large (the chart, in focus; the noise differs: its mean only)
  const sc = SC.applySceneChange(SC.defaultScene(), { preset: 'chart', focus_m: 3 });
  const [w, h] = [320, 240], [, , big] = SC.renderFrame(sc, 2 * w, 2 * h, 0, 1, 1);
  const mean = (at, [x0, y0]) => {
    const [, , rows] = SC.renderFrame(sc, w, h, 0, 1, 1, { at, part: 0.5 });
    let d = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < 2 * w; x++) d += Math.abs(rows[y][x] - big[y + y0][x + 2 * x0]);
    return d / (2 * w * h);
  };
  ok(mean([0.5, 0.5], [w / 2, h / 2]) < 3, `a window of half the frame in its middle: ${mean([0.5, 0.5], [w / 2, h / 2])} levels off a frame of twice the size`);
  ok(mean([0.6, 0.45], [224, 96]) < 3, `the same window at [0.6, 0.45]: ${mean([0.6, 0.45], [224, 96])}`);
  ok(mean([0.5, 0.5], [224, 96]) > 10, 'control: the middle window is not the other one');
  // the user's own picture in the window (scenephoto.mjs), its rows moved by the window as its columns are
  const { keepPhoto, dropPhotos } = await import('../src/lab/scenephoto.mjs');
  const rgb = Uint8Array.from({ length: 3 * 160 * 120 }, (_, i) => { const p = Math.floor(i / 3), x = p % 160 >> 4, y = Math.floor(p / 160) >> 4; return 40 + (x * 37 + y * 71 + i % 3 * 50) % 180; });
  const own = SC.applySceneChange(SC.applySceneChange(SC.defaultScene(), { focus_m: 3 }), { photo: keepPhoto({ w: 160, h: 120, rgb }) });
  const [, , whole] = SC.renderFrame(own, 2 * w, 2 * h, 0, 1, 1), [, , part] = SC.renderFrame(own, w, h, 0, 1, 1, { at: [0.6, 0.45], part: 0.5 });
  const off = ([x0, y0]) => { let d = 0; for (let y = 0; y < h; y++) for (let x = 0; x < 2 * w; x++) d += Math.abs(part[y][x] - whole[y + y0][x + 2 * x0]); return d / (2 * w * h); };
  ok(off([224, 96]) < 3, `the user's picture in the window at [0.6, 0.45]: ${off([224, 96])} levels off a frame of twice the size`);
  ok(off([224, 120]) > 10, `control: the same window without its rows' move: ${off([224, 120])}`);
  dropPhotos();
  // magnify's window from its words: at the edges of the frame it is kept inside, elsewhere about the area's middle
  const words = (x, y, rate) => ({ u32: () => 1, read: (a, n) => (n === 1 ? [1] : [x, y, rate].flatMap((v) => [v & 0xFF, v >> 8 & 0xFF]).slice(a, a + n)) }), Z = { on: 0, x: 0, y: 2, rate: 4, unit: 200, shown: 0 };
  const kept_in = (...a) => { const w0 = magnifyWindow(words(...a), Z); return w0 && [...w0.at, w0.part].map((v) => +v.toFixed(4)); };
  ok(J([kept_in(0, 0, 100), kept_in(20, -30, 1000), kept_in(67, 71, 300), kept_in(-67, -71, 300), kept_in(42, 71, 300)]) === J([null, [0.6, 0.35, 0.1], [0.8333, 0.8333, 0.3333], [0.1667, 0.1667, 0.3333], [0.71, 0.8333, 0.3333]]),
    `magnify's window: ${J([kept_in(0, 0, 100), kept_in(20, -30, 1000), kept_in(67, 71, 300), kept_in(-67, -71, 300), kept_in(42, 71, 300)])}`);
  // the view's shape on the TFT, 3:2 of the 4:3 frame: the area's own height keeps it in, not the window's
  const wide = magnifyWindow(words(67, 71, 300), Z, null, [1, 8 / 9]).at.map((v) => +v.toFixed(4)), low = magnifyWindow(words(20, 60, 300), Z, null, [1, 8 / 9]).at.map((v) => +v.toFixed(4));
  ok(J([wide, low]) === J([[0.8333, 0.8519], [0.6, 0.8]]), `the window about a 3:2 area: ${J([wide, low])}`);
  const box = [0.45, 0.5, 0.55, 0.6];
  ok(inWindow(box, null) === box, 'no window: the box as it is');
  const b = inWindow(box, { at: [0.5, 0.5], part: 0.25 }).map((v) => +v.toFixed(6));
  ok(J(b) === J([0.3, 0.5, 0.7, 0.9]), `a box in a window of a quarter: ${J(b)}`);
  ok(inWindow([0, 0, 0.1, 0.1], { at: [0.5, 0.5], part: 0.25 }) === null, 'a box outside the window');
  ok(J([teleWindow(1, 200), teleWindow(1, 100), teleWindow(0, 200), teleWindow(2, 200)]) === J([{ at: [0.5, 0.5], part: 0.5 }, null, null, null]), 'the converter\'s window: on and over 100 percent only');
  // the rule's forms, in an image made here
  const le = (v) => [v & 0xFF, v >>> 8 & 0xFF, v >>> 16 & 0xFF, v >>> 24], A = 0x62345678;
  const store = [0xfc, 0x8a, ...le(A), 0xfc, 0x8f, ...le(A + 2), 0xf1, 0xd8, 0xfc, 0x83, ...le(A + 4), 0xf1, 0xdc, 0xfc, 0x83, ...le(A + 6), 0xdf, 0xf0, 0x14];
  const unit = [0x2c, 0xc8, 0x00, 0xfb, 0x00, 0x40, 0x14, 0xfb, 0x01, 0x30, 0x0f];
  const shown = [0x1e, 0x80, 0x01, 0xdd, ...le(0x100), 0x00, 0x00, 0x2c, 0x7b, 0x05, 0x89, 0xdd];
  const tele = (get) => [0x80, 0x22, 0xdd, ...le(get - 2), 0x00, 0x04, 0xa0, 0x01, 0xc9, 0x10, 0x80, 0x21, 0xdd, ...le(0x300 - 15), 0x00, 0x04, 0xa0, 0x64, 0xc7, 0x05, 0x80, 0x01, 0xca, 0x03, 0x00];
  const image = (...parts) => { const m = new Uint8Array(4096); for (const [o, x] of parts) m.set(x, o); return m; };
  const all = [[256, store], [512, unit], [1024, shown], [1024 + 3 + 0x100, [0xfc, 0x81, ...le(A + 0x40), 0xde, 0, 0]]];
  ok(J(liveZoom(image(...all)).magnify) === J({ on: A, x: A + 2, y: A + 4, rate: A + 6, shown: A + 0x40, unit: 200 }), `the rule on its forms: ${J(liveZoom(image(...all)))}`);
  for (const k of [0, 1, 2]) ok(liveZoom(image(...all.filter((_, i) => i !== k))).magnify === undefined, `without the form ${k}: no rule`);
  for (const [k, name] of [[0, 'store'], [1, 'unit'], [2, 'shown']]) {
    let refused = '';
    try { liveZoom(image(...all, [2048, all[k][1]])); } catch (e) { refused = e.message; }
    ok(refused.includes(`2 places of the form ${name}`), `the form ${name} twice is refused: ${J(refused)}`);
  }
  // the bodies that keep magnify in settings: the picture's, the middle's and the rate's
  const get = [0xdd, 0, 1, 0, 0, 0x00, 0x04], set = [0x1e, 0x2c, 0xd3, 0x03, 0x85, 0x01, ...get, 0x2c, 0xd3, 0x03, 0x85, 0x01, 0xdd];
  const middle = [0x2c, 0x50, 0x01, ...get, 0x81, 0xf8, 0xc5, 0x10, 0xf0, 0x77, 0xf8, 0x73, 0x02], rate = (id) => [0x2c, id, 0x00, ...get, 0x98, 0x85, 0x04, 0x82, 0x00, 0xdd];
  const kept = [[256, store], [512, unit], [1024, set], [1100, middle], [1200, rate(156)], [1300, rate(156)]];
  ok(J(liveZoom(image(...kept)).magnify) === J({ settings: { shown: 979, at: 336, rate: 156 }, unit: 200 }), `the settings' forms: ${J(liveZoom(image(...kept)))}`);
  for (const [what, parts] of [['no middle', kept.filter((_, i) => i !== 3)], ['two rates', [...kept, [1400, rate(157)]]]]) {
    let refused = '';
    try { liveZoom(image(...parts)); } catch (e) { refused = e.message; }
    ok(refused.includes('want one of each'), `the settings' forms with ${what} are refused: ${J(refused)}`);
  }
  const m = liveZoom(image(...kept)).magnify, win = (shown, x, y, r) => magnifyWindow(null, m, { shown, at: ((x & 0xffff) << 16 | y & 0xffff) >>> 0, rate: r });
  ok(J([win(1, 3, -6, 1000), win(0, 3, -6, 1000), win(1, 0, 0, 100), magnifyWindow(null, m, null)]) === J([{ at: [0.515, 0.47], part: 0.1 }, null, null, null]), `the area from the settings: ${J(win(1, 3, -6, 1000))}`);
  // S-LVMAGNIFY: what the component does with each request, and no rule without its traces
  const does = (...a) => { const v = magnifyStep(...a); return v && [v.method, v.d0 ?? null, v.mode ?? null]; };
  ok(J([does('start', [0, 0], false), does('type', [1, 0], false), does('type', [0, 0], false), does('through', [0, 0], true), does('through', [5, 0], true), does('through', [5, 0], false),
    does('through', [0, 0], false), does('scroll', [3, 0], true), does('end', [0, 0], true)])
    === J([['frame', null, null], ['frame', null, null], ['zoom', 6, 1], ['normal', null, null], ['rate', 5, null], ['zoom', 5, 1], null, ['scroll', 3, null], ['normal', null, null]]), 'the component\'s step for each request');
  ok(liveMagnify(new Uint8Array(4096)) === undefined, 'no trace of startZoomFrame: no rule');
  const T = 0x50000000 + 1536;
  // the getter: its call of the inner function eight bytes on, whose calls give the state's kind and index
  const getter = [1536 + 0x300, [0x1c, 0xcd, 0x08, 0x00, 0xe0, 0x14, 0xdf, 0x00, 0x04, 0x88, 0x3c, 0x50, 0xcd, 0x40, 0x00, 0xf0, 0x1c, 0x83, 0x88, 0xcd, 0x60, 0x00, 0x00, 0x00]];
  const got = liveZoom(image([1536, tele(0x300)], getter));
  ok(J(got) === J({ tele: { active: T, get: T + 0x300, kind: T + 0x300 + 12 + 0x40, index: T + 0x300 + 19 + 0x60, on: 0x22, ratio: 0x21 } }), `the converter's test on its form: ${J(got)}`);
  for (const [what, parts, want] of [['twice', [[1536, tele(0x300)], [2048, tele(0x300)]], '2 places of the form tele'], ['with two getters', [[1536, tele(0x340)]], 'reads its two settings with'],
    ['whose getter has another form', [[1536, tele(0x300)]], '0 pairs of state calls']]) {
    let refused = '';
    try { liveZoom(image(...parts)); } catch (e) { refused = e.message; }
    ok(refused.includes(want), `the converter's test ${what} is refused: ${J(refused)}`);
  }
  return { checks, bad };
}

// one Player session through the steps, the composed picture after each as [w, h, the pixels' R, G, B, 0], and
// after a shot the frame its rec view holds and its file: {step, capture, file}. Every step composes its frame; the
// picture is kept (2 MB) where keep(the step's index) says so, null elsewhere
async function run(mutant, steps, { keep = () => true, ...options } = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { FatVolume, mbrPartition } = await import('../refs/fat.mjs');
  const { ycc_to_rgb } = await import('../src/lab/display.mjs');
  const { magnifyFns } = await import('../src/lab/lvmagnify.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, nvram: 'off', x_mutant: mutant, ...options },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = { steps: [], shots: [] };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const picture = (kept) => {
      const [w, h, raw] = s.frame('boundary', true);
      if (!kept) return null;
      const words = new Uint32Array(raw.buffer, raw.byteOffset, w * h), px = new Uint8Array(4 * w * h), seen = new Map();
      for (let i = 0; i < words.length; i++) {
        const c = words[i] & 0xFFFFFF;
        if (!seen.has(c)) seen.set(c, ycc_to_rgb(c));
        px.set(seen.get(c), 4 * i);
      }
      return [w, h, px];
    };
    const { zoomFns, areaFns } = await import('../src/lab/lvarea.mjs'), at = zoomFns(lab.image).magnify;
    const words = () => { const b = lab.sim.read(at.x, 6); return [0, 2, 4].map((k) => (b[k] | b[k + 1] << 8) << 16 >> 16); };      // the area's middle and its rate
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(60); pl.run_input({ type: 'key', id, action: 'up' }); idle(400); };
    const act = { wait: (ms) => idle(+ms), scene: (preset) => { pl.run_input({ type: 'scene', change: preset === 'off' ? { liveview: false } : { preset, liveview: true } }); idle(300); },
      set: (v) => { pl.run_input({ type: 'token', token: `SET:${v}` }); idle(300); }, dial: (n) => { pl.run_input({ type: 'dial', id: 'main', detents: +n }); idle(400); },
      aspect: (v) => act.set(`${s.lv_native() ? areaFns(lab.image).aspect : 0}=${v}`), plug: () => { pl.run_input({ type: 'hdmi', action: 'plug' }); idle(2500); },
      shot: () => { for (const [id, action, ms] of [['s1', 'down', 600], ['s2', 'down', 700], ['s2', 'up', 0], ['s1', 'up', 2500]]) { pl.run_input({ type: 'key', id, action }); idle(ms); }
        const vol = new FatVolume((lba, n) => card.read(lba, n), mbrPartition(card.read(0, 1)).start), name = s.camapp.images.at(-1)?.file?.path.split('\\').slice(1).join('/'), e = name ? vol.find(name) : null;
        r.shots.push({ step: r.steps.length, capture: s.capture_frame, file: e ? vol.data(e) : null }); } };
    for (const t of steps) {
      const [k, v] = t.split(':');
      (act[k] ?? (() => key(k)))(v);
      r.steps.push({ name: t, picture: picture(keep(r.steps.length)), window: s.lv_window(), tele: s.lv_tele && [s.lv_tele.on, s.lv_tele.ratio], area: words(), geometry: s.lv?.geometry, device: s.device, hdmi: s.hdmi_view?.sent ?? null, state: lab.sim.u32(magnifyFns(lab.image).state) >>> 0 });
    }
    r.used = pl.stand_ins_in_use();
  } catch (e) { r.error = e.stack.slice(0, 900); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

// Where a line of w pixels crosses the middle between the brightness g(x) of the chart's dark and light squares, between
// x0 and x1: pixels from the line's middle, parts of a pixel by interpolation
function crossings(g, w, x0, x1) {
  const out = [], MID = 154;
  for (let x = x0 + 1; x < x1; x++) { const a = g(x - 1) - MID, b = g(x) - MID; if (a < 0 !== b < 0) out.push(x - 0.5 + a / (a - b) - w / 2); }
  return out;
}
const edges = ([w, , px], y, x0, x1) => crossings((x) => px[4 * (y * w + x) + 1], w, x0, x1);
// the middle and the width of the white box in the area's map (the lower right corner; its own frame left out)
function areaBox([w, h, px]) {
  let lo = Infinity, hi = -Infinity;
  for (let y = h - 160; y < h - 72; y++) for (let x = w - 130; x < w - 10; x++) { const o = 4 * (y * w + x); if (Math.min(px[o], px[o + 1], px[o + 2]) > 235) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }
  return { at: (lo + hi + 1) / 2, width: hi - lo + 1 };
}
const near = (a, b, tol) => a !== undefined && Math.abs(a - b) <= tol;

// The chart is 3 m away at 25 mm on 17.4 mm: its squares of 0.1 m are 800 * 0.1 * 25 / (17.4 * 3) = 38.3 pixels of the
// live view's 800, one edge in the middle. The row: above the picture's middle, in the squares, clear of the marks (the AF frame's corners
// with the converter begin 4 rows below it).
// Magnified, the picture is the view's 900 wide (4.2.22): FULL times the rate's.
const FULL = 900 / 800, SQUARE = 800 * 0.1 * 25 / (17.4 * 3), ROW = 226, [LEFT, RIGHT] = [52, 848];
// by body a button's setting and the button, and the setting's value for the Digital Tele-converter; 3352 is Magnify's
const LOUPE = { E143: ['set:571=3352', 'front1', '2108'], E146: ['set:571=3352', 'front1', '2108'], E147: ['set:49=3352', 'ael', '2136'] };

export async function magnifySession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!LOUPE[MODEL]) return { checks: 1, bad: [`${MODEL}: run with OM_EMU_MODEL=E143, E146 or E147`], notes };
  const [set, button] = LOUPE[MODEL], steps = ['wait:1500', 'scene:chart', set, 's1', button, button, 'dial:1', 'right', 'down', 'dial:-1', 'ok'];
  const r = await run(undefined, steps), e = r.steps.map((t) => edges(t.picture, ROW, LEFT, RIGHT));
  ok(!r.error && r.steps.length === steps.length, `${MODEL}: every step runs: ${r.error}`);
  if (r.error) return { checks, bad, notes };
  const [plain, frame, x10, x14, right, down, back, out] = e.slice(3), box = r.steps.map((t) => areaBox(t.picture)).slice(5);
  const squares = (list, size, at, what) => {
    const want = [];
    for (let k = -30; k <= 30; k++) { const x = at + k * size; if (x > LEFT - 448 && x < RIGHT - 452) want.push(x); }
    ok(list.length === want.length && want.every((x, i) => near(list[i], x, 2)), `${MODEL}, ${what}: edges every ${size.toFixed(1)} pixels from ${at.toFixed(1)}: ${list.length}, ${J(list.slice(0, 24).map((x) => +x.toFixed(1)))}, want ${J(want.map((x) => +x.toFixed(1)))}`);
  };
  squares(plain, SQUARE, 0, 'the live view');
  squares(frame, SQUARE, 0, 'the area\'s frame over it (the first press)');
  squares(x10, 10 * FULL * SQUARE, 0, '10x (the second press)');
  squares(x14, 14 * FULL * SQUARE, 0, '14x (the main dial)');
  // an arrow moves the area by 4 / 200 of the frame, so the picture 14 times as far the other way
  squares(right, 14 * FULL * SQUARE, -14 * 900 * 4 / 200, '14x, the area moved right');
  ok(box[2].at - box[1].at >= 2, `${MODEL}: the area's box moves right with it: ${J(box)}`);
  ok(box[0].width > box[1].width && near(box[4].width, box[0].width, 1), `${MODEL}: the box is smaller at 14x than at 10x: ${J(box)}`);
  squares(down, 14 * FULL * SQUARE, -14 * 900 * 4 / 200, '14x, the area moved down (the columns stay)');
  squares(back, 10 * FULL * SQUARE, -10 * 900 * 4 / 200, '10x again, where the area was moved to');
  squares(out, SQUARE, 0, 'magnify left with OK');
  // the rows' edges in a column 60 pixels right of the middle, clear of the marks: down moves the area by 8 / 200 of the
  // frame's height (675 of the view's rows), so the middle edge leaves the picture at the top and the square below it comes in
  const column = ([w, h, px]) => { const lit = (y) => px[4 * (y * w + w / 2 + 60) + 1] > 154, out = []; for (let y = 1; y < h; y++) if (lit(y) !== lit(y - 1)) out.push(y); return out; };
  const y0 = column(r.steps[7].picture), y1 = column(r.steps[8].picture), y2 = 300 - 14 * 675 * 8 / 200 + 14 * FULL * SQUARE;
  ok(y0.length === 1 && near(y0[0], 300, 3) && y1.length === 1 && near(y1[0], y2, 3), `${MODEL}: the rows' edge at 14x and after down: ${J([y0, y1])}, want 300 and ${y2.toFixed(1)}`);
  notes.push(`${MODEL}: ${J(r.steps.map((t) => [t.name, t.window]))}; boxes ${J(box)}; the rows' edge ${y0} -> ${y1}`);
  if (MODEL === 'E143') {
    const s = await run(undefined, steps, { camapp: '1' }), at = (x) => J(x.steps.map((t) => t.window));
    ok(!s.error && at(s) === at(r) && s.used.includes('S-LVMAGNIFY') && !r.used.includes('S-LVMAGNIFY'), `${MODEL} under control camapp 1: S-LVMAGNIFY gives the component's areas: ${s.error ?? at(s)}, want ${at(r)}`);
  }
  // the control
  ok(r.used.includes('A-LVZOOM'), `${MODEL}: A-LVZOOM listed in use`);
  const m = await run('lv-unzoomed', steps.slice(0, 7)), me = m.steps.map((t) => edges(t.picture, ROW, LEFT, RIGHT));
  for (const i of [5, 6]) ok(!m.error && near(me[i][1] - me[i][0], SQUARE, 2) && me[i].length >= 20, `${MODEL}, the mutant lv-unzoomed keeps the squares' size at ${i === 5 ? '10x' : '14x'}: ${m.error ?? J(me[i].slice(0, 8))}`);
  ok(!m.used?.includes('A-LVZOOM'), `${MODEL}, the mutant: A-LVZOOM not listed`);
  return { checks, bad, notes };
}

// the application's limits of the area's middle, in 1/200 of the frame, by Image Aspect and rate (X, the three bodies)
const LIMITS = { '4:3': { 1400: [93, 94], 1000: [90, 92], 300: [67, 71] }, '3:2': { 300: [67, 56] }, '16:9': { 300: [67, 41] }, '1:1': { 300: [42, 71] } }, ASPECT = 269;
export async function edgeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!LOUPE[MODEL]) return { checks: 1, bad: [`${MODEL}: run with OM_EMU_MODEL=E143, E146 or E147`] };
  const [set, button] = LOUPE[MODEL], corner = [...Array(26).fill('right'), ...Array(14).fill('down')];
  const steps = ['wait:1500', 'scene:chart', set, 's1', button, button, 'dial:1', ...corner, 'dial:-1', 'dial:-3', 'ok', ...[2, 3, 4].flatMap((a) => [`set:${ASPECT}=${a}`, button, button, 'dial:-3', ...corner, 'ok'])];
  const at14 = 6 + corner.length, end = (k) => at14 + 4 + k * (corner.length + 5) + corner.length + 3;     // (each aspect's last arrow)
  const corners = [[at14, '4:3'], [at14 + 1, '4:3'], [at14 + 2, '4:3'], [end(0), '3:2'], [end(1), '16:9'], [end(2), '1:1']];
  const r = await run(undefined, steps, { keep: (i) => corners.some(([k]) => k === i) });
  ok(!r.error && r.steps.length === steps.length, `${MODEL}: every step runs: ${r.error}`);
  if (r.error) return { checks, bad };
  for (const [i, aspect] of corners) {
    const { area: [x, y, rate], window: v, picture: [w, h, px], geometry: g } = r.steps[i], half = v ? g.src.map((n, k) => v.part * n / g.frame[k] / 2) : [], want = LIMITS[aspect][rate], what = `${MODEL}, ${aspect}, the corner at ${rate / 100}x`;
    ok(J([x, y]) === J(want), `${what}: the area's middle ${x}, ${y}, want ${want}`);
    const off = v ? v.at.map((c, k) => Math.abs(c - 0.5 - [x, y][k] / 200)) : [1, 1], over = v ? [x, y].map((c, k) => Math.max(0, 0.5 + c / 200 + half[k] - 1)) : [0, 0];
    ok(v && v.at.every((c, k) => c - half[k] > -1e-9 && c + half[k] < 1 + 1e-9) && off.every((d, k) => Math.abs(d - over[k]) < 1e-9), `${what}: the window ${J(v)} is in the frame, off the area's middle by ${off}, want ${over}`);
    // the scene's grain reaches the picture's lower right corner: none of the last 60 rows and columns repeats its
    // neighbour
    const p = new Uint32Array(px.buffer, px.byteOffset, w * h), twice = (n, m, at) => {
      const out = [];
      for (let k = n - 1; k >= n - 60; k--) { let j = 0; while (j < m && p[at(k, j)] === p[at(k - 1, j)]) j++; if (j === m) out.push(k); }
      return out;
    };
    const rows = twice(h, w, (y, x) => y * w + x), columns = twice(w, h, (x, y) => y * w + x);
    ok(!rows.length && !columns.length, `${what}: no row or column twice: rows ${J(rows)}, columns ${J(columns)} are their neighbours'`);
  }
  return { checks, bad };
}

// The view of each output, and the rectangle an aspect ratio has in it: the TFT's in panel pixels; the EVF's (as the
// firmware's style leaves it) and the HDMI output's from the firmware's own view and lvArea's fit (test_lvarea.mjs)
const RECTS = { 1: [[800, 600], [50, 0]], 2: [[900, 600], [0, 0]], 3: [[900, 506], [0, 47]], 4: [[600, 600], [150, 0]] };
const EVF_VIEW = { E143: [[1596, 1080], [2, 4]], E146: [[1596, 1080], [2, 4]], E147: [[1024, 768], [0, 0]] };
export async function aspectSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!LOUPE[MODEL]) return { checks: 1, bad: [`${MODEL}: run with OM_EMU_MODEL=E143, E146 or E147`], notes };
  const [set, button, converter] = LOUPE[MODEL], tele = set.replace('3352', converter), rect = (g) => g && [g.size, g.at];
  // the squares of a step's picture over the middle of its rectangle g, `times` as wide as plain ones: the frame's 1440
  // columns are the squares' unit, whatever part of them the rectangle shows. up: the row above the middle, in heights of
  // the rectangle, and side: the pixels left out at its sides, both clear of the marks
  const squares = (st, g, times, up = 74 / 600, side = 20) => {
    const wide = g.size[0] / 2 - side, unit = g.size[0] / g.src[0] * 1440 * 0.1 * 25 / (17.4 * 3), y = g.at[1] + Math.round(g.size[1] * (0.5 - up)), mid = g.at[0] + g.size[0] / 2 - st.picture[0] / 2;
    const got = edges(st.picture, y, 0, st.picture[0]).map((x) => x - mid).filter((x) => Math.abs(x) < wide);
    const step = times * unit, n = Math.floor((wide - 4) / step), all = Array.from({ length: 2 * n + 1 }, (_, k) => (k - n) * step);
    return [all.every((x) => got.some((v) => near(v, x, 3))) && got.every((v) => near(v, Math.round(v / step) * step, 3)), `${got.length} edges in row ${y}, ${J(got.slice(0, 12).map((x) => +x.toFixed(1)))}, want every ${(times * unit).toFixed(1)}`];
  };
  const loupe = (a) => [`set:${ASPECT}=${a}`, button, button, 'dial:-1', 'ok', 'wait:300'], on = [1, 2, 3, 4].flatMap(loupe);
  const steps = ['wait:1500', 'scene:chart', set, 's1', ...on, 'lv', 'wait:1200', 's1', ...on, 'lv', 'wait:1200', 's1', 'plug', ...on];
  const first = [4, 4 + on.length + 3, 4 + 2 * (on.length + 3) + 1];
  // (of each aspect ratio's six steps the pictures of the fourth, magnified, and the last are read)
  const r = await run(undefined, steps, { hdmi: 'on', keep: (i) => first.some((i0) => i >= i0 && i < i0 + on.length && [3, 5].includes((i - i0) % 6)) });
  ok(!r.error && r.steps.length === steps.length, `${MODEL}: every step runs: ${r.error}`);
  if (r.error) return { checks, bad, notes };
  // (an aspect ratio set while the histogram runs waits for the application's next view, test_lvarea.mjs: the plain
  // rectangle is looked at after magnify. The rate is kept: 10x, then 7x at the first aspect ratio and what the dial makes of it at the next ones)
  const rate = (st) => Math.round(100 / st.window.part) / 100;
  // (0.23: the row above the AF frame's corners in E147's viewfinder)
  for (const [name, i0, view, device] of [['the TFT', first[0], [[900, 600], [0, 0]], 'tft'], ['the EVF', first[1], EVF_VIEW[MODEL], 'evf'], ['the TFT, HDMI open', first[2], [[900, 600], [0, 0]], 'tft']]) {
    for (const a of [1, 2, 3, 4]) {
      const at = i0 + 6 * (a - 1), [, , , big, , out] = r.steps.slice(at, at + 6), what = `${MODEL}, ${name}, Image Aspect ${a}`;
      // (with the HDMI output open the panel's plain rectangle has the shape alone: lvarea.mjs areaOn)
      const plain = device === 'tft' ? J(rect(out.geometry)) === J(RECTS[a]) : near(out.geometry.size[0] / out.geometry.size[1], [4 / 3, 3 / 2, 16 / 9, 1][a - 1], 0.01);
      ok(big.device === device && big.window !== null && J(rect(big.geometry)) === J(view) && out.window === null && plain,
        `${what}: magnified the whole view, then its own rectangle: ${J([big, out].map((st) => [st.device, st.window, rect(st.geometry)]))}, want ${J(view)}`);
      for (const [st, times] of [[big, big.window ? rate(big) : 0], [out, 1]]) { const [good, said] = squares(st, st.geometry, times, ...(times > 1 && device === 'evf' && MODEL === 'E147' ? [0.23] : [])); ok(good, `${what}, ${times}x: ${said}`); }
      if (name === 'the TFT, HDMI open') ok(J(rect(big.hdmi)) === J([[1920, 1080], [0, 0]]) && near(big.hdmi.src[0], 1440, 2) && near(big.hdmi.src[1], 810, 1) && J(out.hdmi.size) === J([[1440, 1620, 1920, 1080][a - 1], 1080]),
        `${what}, the output: ${J([big, out].map((st) => st.hdmi))}`);
    }
  }
  // the converter at the same aspect ratios (the menu between: the next view): its picture keeps their rectangle; a file
  // at 16:9
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const c = await run(undefined, ['wait:1500', 'scene:chart', tele, 's1', button, ...[2, 4, 3].flatMap((a) => [`set:${ASPECT}=${a}`, 'menu', 'menu']), 'shot', button]), T = c.steps;
  ok(!c.error, `${MODEL}, the converter's session: ${c.error}`);
  for (const [i, a, times] of c.error ? [] : [[4, 1, 2], [7, 2, 2], [10, 4, 2], [13, 3, 2], [14, 3, 2], [15, 3, 1]]) {
    const [good, said] = squares(T[i], T[i].geometry, times, ...(times === 2 ? [0.2, 70] : []));
    ok(J(rect(T[i].geometry)) === J(RECTS[a]) && good, `${MODEL}, the converter ${times === 2 ? 'on' : 'off'}, Image Aspect ${a}: ${J(rect(T[i].geometry))}; ${said}`);
  }
  const file = c.shots[0]?.file, d = file ? decodeJpeg(file) : null;
  const inFile = d ? crossings((x) => d.components[0].samples[Math.round(d.height * 0.4) * d.components[0].width + x], d.width, 4, d.width - 4).map((x) => x * 800 / d.width) : [];
  ok(d && near(d.width / d.height, 16 / 9, 0.01) && every(inFile, 2 * SQUARE, 0, -398, 398, 4.5), `${MODEL}, the converter's file at 16:9: ${d && [d.width, d.height]}, ${J(inFile.map((x) => +x.toFixed(1)))}`);
  // the control
  const m = await run('magnify-in-aspect', ['wait:1500', 'scene:chart', set, 's1', `set:${ASPECT}=4`, button, button, 'dial:-1']), last = m.steps.at(-1);
  const side = (st) => { const [w, , px] = st.picture; let n = 0; for (let x = 20; x < 140; x++) n += px[4 * (226 * w + x) + 1]; return n / 120; };
  ok(!m.error && J(rect(last.geometry)) === J(RECTS[4]) && side(last) < 20 && side(r.steps[first[0] + 21]) > 40, `${MODEL}, the mutant magnify-in-aspect keeps the 1:1 rectangle and its black sides: ${m.error ?? J([rect(last.geometry), side(last), side(r.steps[first[0] + 21])])}`);
  notes.push(`${MODEL}: ${J(first.map((i0) => [1, 2, 3, 4].map((a) => rate(r.steps[i0 + 6 * (a - 1) + 3]))))} times; EVF ${J(rect(r.steps[first[1]].geometry))}`);
  return { checks, bad, notes };
}

// the Digital Tele-converter's value for STAND_IN's button (E148's: the later builds', as LOUPE's E147)
const TELE_VALUE = { E148: '2136' }, TELE = '34';
// The bodies whose shooting component does not run: a button's setting with Magnify's value (E122's EXP button has it
// from the start), the button, the plain live view's width on the 720 pixels of the screen, all of which the enlarged
// picture fills (docs/hle-gaps/4.2.md 4.2.22), and the rate one click of the
// dial gives from 10x (E133's goes the other way)
const STAND_IN = { E118: ['set:571=2268', 'shortcut', 640], E120: ['set:571=2268', 'shortcut', 640], E122: ['wait:1', 'exp', 640], E125: ['set:571=2274', 'ael', 640],
  E130: ['set:47=2274', 'custom_key', 640], E133: ['set:47=2274', 'custom_key', 640, 7], E134: ['set:570=3352', 'ael', 640], E137: ['set:570=3352', 'ael', 640], E139: ['set:570=3352', 'ael', 640],
  E140: ['set:47=3474', 'custom_key', 640], E142: ['set:47=3474', 'custom_key', 640], E144: ['set:570=3352', 'ael', 640], E148: ['set:1964=3352', 'ael', 640] };
export async function standInSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!STAND_IN[MODEL]) return { checks: 1, bad: [`${MODEL}: run with OM_EMU_MODEL one of ${Object.keys(STAND_IN)}`], notes };
  const [set, button, view, turned = 14] = STAND_IN[MODEL], square = view * 0.1 * 25 / (17.4 * 3), FULL_VIEW = 720, big = FULL_VIEW * 0.1 * 25 / (17.4 * 3), STOPPED = 0x02010202;
  const steps = ['wait:500', 'scene:chart', set, 's1', button, button, 'dial:1', 'right', 'down', 'dial:-1', 'ok', button, button, 'play', 'play', 'aspect:3', 's1', button, button, 'ok', 'wait:300'];
  const r = await run(undefined, steps), say = (l) => J(l.map((x) => +x.toFixed(1)));
  ok(!r.error && r.steps.length === steps.length, `${MODEL}: every step runs: ${r.error}`);
  if (r.error) return { checks, bad, notes };
  // the edges in a row above the middle as far as the view has no marks: plain, the icons at the sides are left out
  const seen = (t, to) => edges(t.picture, 181, 0, 720).filter((x) => Math.abs(x) < to), wide = FULL_VIEW / 2 - 45, step = 3 / 200;
  for (const [i, size, at, what] of [[3, 1, 0, 'the live view'], [4, 1, 0, 'the area\'s frame over it (the first press)'], [5, 10, 0, '10x (the second press)'], [6, turned, 0, `${turned}x (the main dial)`],
    [7, turned, -turned * FULL_VIEW * step, 'the area moved right by 3 / 200 of the frame'], [8, turned, -turned * FULL_VIEW * step, 'moved down (the columns stay)'], [9, 10, -10 * FULL_VIEW * step, '10x again, where it was moved to'],
    [10, 1, 0, 'left with OK'], [12, 10, -10 * FULL_VIEW * step, 'magnified again: the area is kept'], [18, 10, -10 * FULL_VIEW * step, 'magnified at Image Aspect 16:9'], [20, FULL_VIEW / view, 0, 'left with OK at 16:9']]) {
    const to = size < 2 ? 280 : wide, got = seen(r.steps[i], to), one = size < 2 ? square : big;
    ok(every(got, size * one, at, -to, to), `${MODEL}, ${what}: edges every ${(size * one).toFixed(1)} pixels from ${at.toFixed(1)}: ${got.length}, ${say(got)}`);
  }
  const shape = (i) => { const g = r.steps[i].geometry; return g && [g.size, g.at]; };
  ok([5, 6, 7, 8, 9, 12, 18].every((i) => J(shape(i)) === '[[720,480],[0,0]]') && [3, 4, 10].every((i) => J(shape(i)) === '[[640,480],[40,0]]') && [17, 20].every((i) => J(shape(i)) === '[[720,404],[0,38]]'), `${MODEL}: the enlarged picture fills the view: ${J(r.steps.map((t, i) => [t.name, shape(i)]))}`);
  // the edge of two rows of squares, in a column 60 pixels right of the middle: down moves the area by 6 / 200 of the
  // frame's height, 540 of the view's rows
  const column = ([w, h, px]) => { const lit = (y) => px[4 * (y * w + w / 2 + 60) + 1] > 154, out = []; for (let y = 6; y < h - 6; y++) if (lit(y) !== lit(y - 1)) out.push(y); return out; };
  const y0 = column(r.steps[7].picture), y1 = column(r.steps[8].picture), y2 = 240 - turned * 540 * 6 / 200;
  ok(y0.some((y) => near(y, 240, 3)) && y1.some((y) => near(y, y2, 3)) && !y1.some((y) => near(y, 240, 3)), `${MODEL}: the rows' edge before and after down: ${J([y0, y1])}, want 240 and ${y2.toFixed(1)}`);
  ok(r.steps[13].window === null, `${MODEL}: PLAY leaves the enlarged picture: ${J(r.steps[13].window)}`);
  // running with the AF frame's area, 0x01010102; E120 has 0x01030202 while the picture is enlarged (X)
  const states = r.steps.map((t) => t.state);
  ok([3, 10, 13].every((i) => states[i] === STOPPED) && [4, 5, 9, 12].every((i) => [0x01010102, 0x01030202].includes(states[i])), `${MODEL}: the capability's state is lent for magnify alone: ${J(states.map((x) => x.toString(16)))}`);
  ok(r.used.includes('A-LVZOOM') && r.used.includes('S-LVMAGNIFY'), `${MODEL}: A-LVZOOM and S-LVMAGNIFY listed in use`);
  notes.push(`${MODEL}: ${J(r.steps.map((t) => [t.name, t.window]))}; the rows' edge ${y0} -> ${y1}`);
  // the live view switched off and on in the middle of magnify: what ends magnify is answered all the same, and the
  // picture comes back as it was
  const c = await run(undefined, [...steps.slice(0, 6), 'scene:off', 'ok', 'scene:chart']), end = c.steps.at(-1);
  ok(!c.error && c.steps[5].window !== null && end.window === null && end.state === STOPPED && every(seen(end, 280), square, 0, -280, 280), `${MODEL}: OK with the live view off ends magnify: ${c.error ?? J([c.steps[5].window, end.window, end.state.toString(16), say(seen(end, 280))])}`);
  // the control: the same screen without the stand-in
  const m = await run('no-lvmagnify', steps.slice(0, 7)), corner = ([w, h, px]) => { let n = 0; for (let y = h - 50; y < h - 10; y++) for (let x = 20; x < 90; x++) { const o = 4 * (y * w + x); if (px[o + 1] > 180 && px[o] < 90) n++; } return n; };
  ok(!m.error && [5, 6].every((i) => every(seen(m.steps[i], 280), square, 0, -280, 280) && m.steps[i].window === null), `${MODEL}, the mutant no-lvmagnify keeps the squares' size: ${m.error ?? say(seen(m.steps[5], 280))}`);
  ok(!m.error && corner(m.steps[5].picture) > 50 && corner(m.steps[3].picture) === 0, `${MODEL}, the mutant: the screen says 10x all the same: ${m.error ?? J([corner(m.steps[3].picture), corner(m.steps[5].picture)])} green pixels`);
  ok(!m.used?.includes('A-LVZOOM') && !m.used?.includes('S-LVMAGNIFY'), `${MODEL}, the mutant: neither listed`);
  // the converter by the same button: E122's EXP button too needs the setting, Magnify is its start's
  const id = { E122: '571' }[MODEL] ?? set.match(/^set:(\d+)=/)[1], tele = ['wait:500', 'scene:chart', `set:${id}=${TELE_VALUE[MODEL] ?? TELE}`, 's1', button, button];
  const same = (t, size) => every(seen(t, 280), size * square, 0, -280, 280);
  const v = await run(undefined, tele), at = v.steps.map((t) => [t.tele, t.window]), half = { at: [0.5, 0.5], part: 0.5 };
  ok(!v.error && J(at.slice(3)) === J([[[0, 100], null], [[1, 200], half], [[0, 100], null]]), `${MODEL}, the converter's key once and again: settings 34 and 33 and the part shown: ${v.error ?? J(at.slice(3))}`);
  ok(!v.error && same(v.steps[3], 1) && same(v.steps[4], 2) && same(v.steps[5], 1), `${MODEL}, the converter: the squares twice as wide, then as before: ${v.error ?? v.steps.slice(3).map((t) => say(seen(t, 280))).join(' ')}`);
  const u = await run('tele-unzoomed', tele.slice(0, 5));
  ok(!u.error && J(u.steps[4].tele) === '[1,200]' && u.steps[4].window === null && same(u.steps[4], 1), `${MODEL}, the mutant tele-unzoomed: the settings change, the squares do not: ${u.error ?? J([u.steps[4].tele, say(seen(u.steps[4], 280))])}`);
  return { checks, bad, notes };
}

// The requests' ids, startZoomFrame's to scrollZoomThrough's and setThroughType's, by body (X: E118 and E143 sent them)
const IDS = { E118: [16433, 16457], E120: [16433, 16457], E122: [16433, 16457], E125: [16433, 16457], E129: [16433, 16457], E130: [16433, 16457], E132: [16433, 16457], E133: [16433, 16457],
  E134: [16433, 16457], E137: [966, 990], E139: [971, 995], E140: [966, 990], E142: [966, 990], E143: [966, 989], E144: [971, 995], E145: [976, 1000], E146: [966, 989], E147: [966, 989], E148: [967, 991] };
export async function magnifyRules() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const fs = await import('node:fs'), REPO = new URL('../../', import.meta.url).pathname;
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { liveZoom, liveMagnify } = await import('../src/fw/facts.mjs');
  const { notRun } = await import('./testrun.mjs');
  const kept = [], read = [];
  for (const [code, m] of Object.entries(MODELS)) {
    const file = REPO + romPath(m);
    if (!IDS[code]) continue;
    if (!fs.existsSync(file)) { notRun(`the magnify rules on ${code}`, 'its main block is not unpacked'); continue; }
    const img = expandImage(new Uint8Array(fs.readFileSync(file)), { base: m.image_base, preload: [] });
    let F, z;
    try { F = liveMagnify(img); z = liveZoom(img).magnify; } catch (e) { ok(false, `${code}: ${e.message}`); continue; }
    const [start, type] = IDS[code];
    ok(J(F?.ids) === J({ start, end: start + 1, through: start + 2, type, scroll: start + 3 }), `${code}: the requests' ids ${J(F?.ids)}`);
    ok(z !== undefined && F.create.fn < F.mode.fn && [F.normal, F.frame, F.zoom, F.rate, F.scroll].every((f) => Math.abs(f.fn - F.instance.fn) < 0x400), `${code}: magnify's words and the controller's methods: ${J([z, F])}`);
    if (z?.settings) kept.push(code);
    read.push(code);
    if (code !== 'E143') continue;
    // the controls: the step that makes the controller's parts changed, and a second one
    const o = F.create.fn - 0x50000000, at = img.indexOf(0xfa, o + 0x22);
    for (const [what, change] of [['changed', (x) => { x[at + 2] ^= 4; }], ['twice', (x) => { x.copyWithin(0x100, at - 1, at + 20); }]]) {
      const x = img.slice(); change(x);
      let refused = '';
      try { liveMagnify(x); } catch (e) { refused = e.message; }
      ok(refused.includes(`${what === 'twice' ? 2 : 0} places of createLiveViewParts`), `createLiveViewParts ${what} is refused: ${J(refused)}`);
    }
  }
  ok(read.includes('E143') && J(kept) === J(['E118', 'E120', 'E122'].filter((c) => read.includes(c)).sort((a, b) => read.indexOf(a) - read.indexOf(b))), `the bodies that keep the area in settings: ${kept} of ${read}`);
  notes.push(`${read.length} bodies read`);
  return { checks, bad, notes };
}

// edges every `size` pixels from `at`, all that lie between x0 and x1 (from the middle), within tol
function every(list, size, at, x0, x1, tol = 2) {
  const want = [];
  for (let k = -60; k <= 60; k++) { const x = at + k * size; if (x > x0 && x < x1) want.push(x); }
  return list.length === want.length && want.every((x, i) => near(list[i], x, tol));
}

export async function teleSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!LOUPE[MODEL]) return { checks: 1, bad: [`${MODEL}: run with OM_EMU_MODEL=E143, E146 or E147`], notes };
  const { decodeJpeg } = await import('../src/lab/jpeg.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const [set, button, converter] = LOUPE[MODEL], say = (l) => J(l.slice(0, 24).map((x) => +x.toFixed(1)));
  // the file's edges at the same height as ROW in the live view, in pixels of the live view's 800 (the lab's JPEG places an
  // edge to about a block of 8 of its 1600: within 4.5)
  const inFile = (f) => {
    const { width: w, height: h, components: [c] } = decodeJpeg(f), y = Math.round(h * ROW / 600);
    return crossings((x) => c.samples[y * c.width + x], w, 4, w - 4).map((x) => x * 800 / w);
  };
  const inCapture = ([w, h, rows]) => crossings((x) => rows[Math.round(h * ROW / 600)][2 * x], w, 4, w - 4).map((x) => x * 800 / w);
  const shot = (r, k, size, what) => {
    const { capture, file } = r.shots[k] ?? {}, x = file ? readExif(file) : null, f = file ? inFile(file) : [], c = capture ? inCapture(capture) : [];
    ok(every(f, size, 0, -398, 398, 4.5), `${MODEL}, ${what}: the file's edges every ${size.toFixed(1)} of 800: ${f.length}, ${say(f)}`);
    ok(every(c, size, 0, -398, 398), `${MODEL}, ${what}: the rec view's frame, the same: ${c.length}, ${say(c)}`);
    return { size: [x?.exif?.get(0xA002), x?.exif?.get(0xA003)], zoom: x?.exif?.get(0xA404) };
  };
  const tele = set.replace('3352', converter);       // the button's setting: the Digital Tele-converter, on and off
  const steps = ['wait:1500', 'scene:chart', 's1', 'shot', tele, button, 'shot', 'play', 'play', set, 's1', button, button, 'shot', 'ok', tele, button, 'shot'];
  const r = await run(undefined, steps), e = r.steps.map((t) => edges(t.picture, ROW, LEFT, RIGHT));
  ok(!r.error && r.steps.length === steps.length, `${MODEL}: every step runs: ${r.error}`);
  if (r.error) return { checks, bad, notes };
  for (const [i, size, what] of [[2, 1, 'off'], [4, 1, 'off, the button set'], [5, 2, 'on'], [6, 2, 'on, after a shot'], [7, 2, 'the picture in playback'], [8, 2, 'back from playback'],
    [11, 2, 'the frame of magnify\'s area'], [12, 10 * FULL, 'magnified: the rate is of the whole sensor, on the whole view'], [14, 2, 'magnify left'], [16, 1, 'off again'], [17, 1, 'off, after a shot']]) {
    ok(every(e[i], size * SQUARE, 0, LEFT - 448, RIGHT - 452), `${MODEL}, the converter ${what} (step ${steps[i]}): edges every ${(size * SQUARE).toFixed(1)} pixels: ${e[i].length}, ${say(e[i])}`);
  }
  const x = [shot(r, 0, SQUARE, 'a shot without it'), shot(r, 1, 2 * SQUARE, 'a shot with it'), shot(r, 2, 2 * SQUARE, 'a shot from the magnified screen'), shot(r, 3, SQUARE, 'a shot after it')];
  ok(x.every((v) => J(v.size) === '[5184,3888]') && J(x.map((v) => v.zoom)) === '[[100,100],[200,100],[200,100],[100,100]]', `${MODEL}: Exif's image size and DigitalZoomRatio of the four files: ${J(x)}`);
  ok(r.used.includes('A-LVZOOM'), `${MODEL}: A-LVZOOM listed in use`);
  notes.push(`${MODEL}: ${J(r.steps.map((t) => [t.name, t.window?.part ?? 1]))}; ${J(x)}`);
  // the control
  const m = await run('tele-unzoomed', steps.slice(0, 7)), me = m.steps.map((t) => edges(t.picture, ROW, LEFT, RIGHT)), mf = m.shots[1]?.file ? inFile(m.shots[1].file) : [];
  ok(!m.error && every(me[5], SQUARE, 0, LEFT - 448, RIGHT - 452) && every(mf, SQUARE, 0, -398, 398, 4.5), `${MODEL}, the mutant tele-unzoomed keeps the squares' size in both: ${m.error ?? J([say(me[5]), say(mf)])}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--rules', '--session', '--magnify', '--edge', '--aspect', '--stand-in', '--tele']);
  const argv = process.argv.slice(2), want = (x) => argv.length === 0 || argv.includes(x) || (x !== '--units' && argv.includes('--session'));
  const byHand = ['--rules', '--stand-in'];         // not in --session, nor without an argument
  let n = 0;
  for (const [flag, name, fn] of [['--units', 'the part of the sensor shown, units', lvLoupeUnits], ['--rules', 'magnify\'s rules on the bodies in unpacked/', magnifyRules],
    ['--magnify', 'magnify', magnifySession], ['--edge', 'magnify at the frame\'s corner', edgeSession], ['--aspect', 'magnify and the converter by Image Aspect', aspectSession], ['--stand-in', 'magnify without the shooting component', standInSession],
    ['--tele', 'the Digital Tele-converter', teleSession]]) {
    if (!(byHand.includes(flag) ? argv.includes(flag) : want(flag))) continue;
    const r = await fn();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
