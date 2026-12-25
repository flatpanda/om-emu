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
//                  Image Aspect 4:3 and 1:1: its middle is the application's (LIMITS), the window lies in the frame, no
//                  further from that middle than the frame's edge asks, and shows no row or column twice
//   teleSession    (firmware) the same three bodies: the converter on (2x) and off by a button, a shot with each: the
//                  chart's edges twice as far from the middle in the live view, in the rec view's frame and in the file's
//                  JPEG, decoded; the file's Exif keeps 5184 x 3888 and says DigitalZoomRatio 200 / 100; off, both as
//                  before. Magnified, the picture is the same with the converter on and off, and a shot from there is not
//                  magnified. Negative control: the mutant tele-unzoomed, which ignores the ratio
//   node emu/test/test_lvloupe.mjs [--units] [--session | --magnify | --edge | --tele]        (OM_EMU_MODEL=E143, E146 or E147 for a session)
const J = JSON.stringify;

export async function lvLoupeUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const SC = await import('../src/lab/scene.mjs');
  const { inWindow, teleWindow, magnifyWindow } = await import('../src/lab/lvarea.mjs');
  const { liveZoom } = await import('../src/fw/facts.mjs');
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
  const words = (x, y, rate) => ({ u32: () => 1, read: (a, n) => (n === 1 ? [1] : [x, y, rate].flatMap((v) => [v & 0xFF, v >> 8 & 0xFF])) }), Z = { on: 0, x: 0, unit: 200, shown: 0 };
  const win = (...a) => { const w0 = magnifyWindow(words(...a), Z); return w0 && [...w0.at, w0.part].map((v) => +v.toFixed(4)); };
  ok(J([win(0, 0, 100), win(20, -30, 1000), win(67, 71, 300), win(-67, -71, 300), win(42, 71, 300)]) === J([null, [0.6, 0.35, 0.1], [0.8333, 0.8333, 0.3333], [0.1667, 0.1667, 0.3333], [0.71, 0.8333, 0.3333]]),
    `magnify's window: ${J([win(0, 0, 100), win(20, -30, 1000), win(67, 71, 300), win(-67, -71, 300), win(42, 71, 300)])}`);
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
  ok(J(liveZoom(image(...all)).magnify) === J({ on: A, x: A + 2, y: A + 4, rate: A + 6, unit: 200, shown: A + 0x40 }), `the rule on its forms: ${J(liveZoom(image(...all)))}`);
  for (const k of [0, 1, 2]) ok(liveZoom(image(...all.filter((_, i) => i !== k))).magnify === undefined, `without the form ${k}: no rule`);
  for (const [k, name] of [[0, 'store'], [1, 'unit'], [2, 'shown']]) {
    let refused = '';
    try { liveZoom(image(...all, [2048, all[k][1]])); } catch (e) { refused = e.message; }
    ok(refused.includes(`2 places of the form ${name}`), `the form ${name} twice is refused: ${J(refused)}`);
  }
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
// after a shot the frame its rec view holds and its file: {step, capture, file}
async function run(mutant, steps) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { FatVolume, mbrPartition } = await import('../refs/fat.mjs');
  const { ycc_to_rgb } = await import('../src/lab/display.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = { steps: [], shots: [] };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const picture = () => {
      const [w, h, raw] = s.frame('boundary', true), words = new Uint32Array(raw.buffer, raw.byteOffset, w * h), px = new Uint8Array(4 * w * h), seen = new Map();
      for (let i = 0; i < words.length; i++) {
        const c = words[i] & 0xFFFFFF;
        if (!seen.has(c)) seen.set(c, ycc_to_rgb(c));
        px.set(seen.get(c), 4 * i);
      }
      return [w, h, px];
    };
    const { zoomFns } = await import('../src/lab/lvarea.mjs'), at = zoomFns(lab.image).magnify;
    const words = () => { const b = lab.sim.read(at.x, 6); return [0, 2, 4].map((k) => (b[k] | b[k + 1] << 8) << 16 >> 16); };      // the area's middle and its rate
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(60); pl.run_input({ type: 'key', id, action: 'up' }); idle(400); };
    const act = { wait: (ms) => idle(+ms), scene: (preset) => { pl.run_input({ type: 'scene', change: { preset, liveview: true } }); idle(300); },
      set: (v) => { pl.run_input({ type: 'token', token: `SET:${v}` }); idle(300); }, dial: (n) => { pl.run_input({ type: 'dial', id: 'main', detents: +n }); idle(400); },
      shot: () => { for (const [id, action, ms] of [['s1', 'down', 600], ['s2', 'down', 700], ['s2', 'up', 0], ['s1', 'up', 2500]]) { pl.run_input({ type: 'key', id, action }); idle(ms); }
        const vol = new FatVolume((lba, n) => card.read(lba, n), mbrPartition(card.read(0, 1)).start), name = s.camapp.images.at(-1)?.file?.path.split('\\').slice(1).join('/'), e = name ? vol.find(name) : null;
        r.shots.push({ step: r.steps.length, capture: s.capture_frame, file: e ? vol.data(e) : null }); } };
    for (const t of steps) {
      const [k, v] = t.split(':');
      (act[k] ?? (() => key(k)))(v);
      r.steps.push({ name: t, picture: picture(), window: s.lv_window(), area: words() });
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
const SQUARE = 800 * 0.1 * 25 / (17.4 * 3), ROW = 226, [LEFT, RIGHT] = [52, 848];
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
  squares(x10, 10 * SQUARE, 0, '10x (the second press)');
  squares(x14, 14 * SQUARE, 0, '14x (the main dial)');
  // an arrow moves the area by 4 / 200 of the frame, so the picture 14 times as far the other way
  squares(right, 14 * SQUARE, -14 * 800 * 4 / 200, '14x, the area moved right');
  ok(box[2].at - box[1].at >= 2, `${MODEL}: the area's box moves right with it: ${J(box)}`);
  ok(box[0].width > box[1].width && near(box[4].width, box[0].width, 1), `${MODEL}: the box is smaller at 14x than at 10x: ${J(box)}`);
  squares(down, 14 * SQUARE, -14 * 800 * 4 / 200, '14x, the area moved down (the columns stay)');
  squares(back, 10 * SQUARE, -10 * 800 * 4 / 200, '10x again, where the area was moved to');
  squares(out, SQUARE, 0, 'magnify left with OK');
  // the rows' edges in a column 60 pixels right of the middle, clear of the marks: down moves the area by 8 / 200 of the
  // frame's height, so the middle edge leaves the picture at the top and the square below it comes in
  const column = ([w, h, px]) => { const lit = (y) => px[4 * (y * w + w / 2 + 60) + 1] > 154, out = []; for (let y = 1; y < h; y++) if (lit(y) !== lit(y - 1)) out.push(y); return out; };
  const y0 = column(r.steps[7].picture), y1 = column(r.steps[8].picture), y2 = 300 - 14 * 600 * 8 / 200 + 14 * SQUARE;
  ok(y0.length === 1 && near(y0[0], 300, 3) && y1.length === 1 && near(y1[0], y2, 3), `${MODEL}: the rows' edge at 14x and after down: ${J([y0, y1])}, want 300 and ${y2.toFixed(1)}`);
  notes.push(`${MODEL}: ${J(r.steps.map((t) => [t.name, t.window]))}; boxes ${J(box)}; the rows' edge ${y0} -> ${y1}`);
  // the control
  ok(r.used.includes('A-LVZOOM'), `${MODEL}: A-LVZOOM listed in use`);
  const m = await run('lv-unzoomed', steps.slice(0, 7)), me = m.steps.map((t) => edges(t.picture, ROW, LEFT, RIGHT));
  for (const i of [5, 6]) ok(!m.error && near(me[i][1] - me[i][0], SQUARE, 2) && me[i].length >= 20, `${MODEL}, the mutant lv-unzoomed keeps the squares' size at ${i === 5 ? '10x' : '14x'}: ${m.error ?? J(me[i].slice(0, 8))}`);
  ok(!m.used?.includes('A-LVZOOM'), `${MODEL}, the mutant: A-LVZOOM not listed`);
  return { checks, bad, notes };
}

// the application's limits of the area's middle, in 1/200 of the frame, by Image Aspect and rate (X, the three bodies)
const LIMITS = { '4:3': { 1400: [93, 94], 1000: [90, 92], 300: [67, 71] }, '1:1': { 300: [42, 71] } }, ASPECT = 269;
export async function edgeSession() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!LOUPE[MODEL]) return { checks: 1, bad: [`${MODEL}: run with OM_EMU_MODEL=E143, E146 or E147`] };
  const [set, button] = LOUPE[MODEL], corner = [...Array(26).fill('right'), ...Array(14).fill('down')];
  const steps = ['wait:1500', 'scene:chart', set, 's1', button, button, 'dial:1', ...corner, 'dial:-1', 'dial:-3', 'ok', `set:${ASPECT}=4`, button, button, 'dial:-3', ...corner];
  const r = await run(undefined, steps);
  ok(!r.error && r.steps.length === steps.length, `${MODEL}: every step runs: ${r.error}`);
  if (r.error) return { checks, bad };
  const at14 = 6 + corner.length;
  for (const [i, aspect] of [[at14, '4:3'], [at14 + 1, '4:3'], [at14 + 2, '4:3'], [steps.length - 1, '1:1']]) {
    const { area: [x, y, rate], window: v, picture: [w, h, px] } = r.steps[i], want = LIMITS[aspect][rate], what = `${MODEL}, ${aspect}, the corner at ${rate / 100}x`;
    ok(J([x, y]) === J(want), `${what}: the area's middle ${x}, ${y}, want ${want}`);
    const off = v ? v.at.map((c, k) => Math.abs(c - 0.5 - [x, y][k] / 200)) : [1, 1], over = v ? [x, y].map((c) => Math.max(0, 0.5 + c / 200 + v.part / 2 - 1)) : [0, 0];
    ok(v && v.at.every((c) => c - v.part / 2 > -1e-9 && c + v.part / 2 < 1 + 1e-9) && off.every((d, k) => Math.abs(d - over[k]) < 1e-9), `${what}: the window ${J(v)} is in the frame, off the area's middle by ${off}, want ${over}`);
    // the chart's squares reach the picture's lower edge: the last rows are not one row again and again
    const row = (n) => { let sum = 0; for (let k = 0; k < w; k += 7) sum += px[4 * (n * w + k) + 1]; return sum; };
    if (i === at14 + 2) ok(new Set(Array.from({ length: 30 }, (_, k) => row(h - 1 - k))).size > 3, `${what}: the picture's last rows differ`);
  }
  return { checks, bad };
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
    [11, 2, 'the frame of magnify\'s area'], [12, 10, 'magnified: the rate is of the whole sensor'], [14, 2, 'magnify left'], [16, 1, 'off again'], [17, 1, 'off, after a shot']]) {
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
  const argv = process.argv.slice(2), want = (x) => argv.length === 0 || argv.includes(x) || (x !== '--units' && argv.includes('--session'));
  let n = 0;
  for (const [flag, name, fn] of [['--units', 'the part of the sensor shown, units', lvLoupeUnits], ['--magnify', 'magnify', magnifySession], ['--edge', 'magnify at the frame\'s corner', edgeSession],
    ['--tele', 'the Digital Tele-converter', teleSession]]) {
    if (!want(flag)) continue;
    const r = await fn();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
