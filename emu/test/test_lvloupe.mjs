// The part of the sensor the live view shows: magnify (src/lab/lvarea.mjs magnifyWindow, src/fw/facts.mjs liveZoom;
// docs/hle-gaps/4.2.md 4.2.12):
//   lvLoupeUnits   (firmware-free) the renderer's window against the same part of a larger frame; a box in a window; the
//                  rule gives nothing for an image without its forms and refuses one with a form twice
//   magnifySession (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E143, E146 and E147, each in a process of
//                  its own): the edges of the chart's squares in the composed picture, before and at each step of magnify
//                  (the area's frame alone, 10x, 14x, the area moved right and down, out): their distance from the middle
//                  grows by the rate the screen prints, the edge in the middle moves by the area's own step, with the
//                  area's box in the corner of the screen. Negative control: the mutant lv-unzoomed, which ignores the
//                  area and its rate, leaves every edge where it was
//   node emu/test/test_lvloupe.mjs [--units] [--session | --magnify]        (OM_EMU_MODEL=E143, E146 or E147 for a session)
const J = JSON.stringify;

export async function lvLoupeUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const SC = await import('../src/lab/scene.mjs');
  const { inWindow } = await import('../src/lab/lvarea.mjs');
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
  const box = [0.45, 0.5, 0.55, 0.6];
  ok(inWindow(box, null) === box, 'no window: the box as it is');
  const b = inWindow(box, { at: [0.5, 0.5], part: 0.25 }).map((v) => +v.toFixed(6));
  ok(J(b) === J([0.3, 0.5, 0.7, 0.9]), `a box in a window of a quarter: ${J(b)}`);
  ok(inWindow([0, 0, 0.1, 0.1], { at: [0.5, 0.5], part: 0.25 }) === null, 'a box outside the window');
  // the rule's forms, in an image made here
  const le = (v) => [v & 0xFF, v >>> 8 & 0xFF, v >>> 16 & 0xFF, v >>> 24], A = 0x62345678;
  const store = [0xfc, 0x8a, ...le(A), 0xfc, 0x8f, ...le(A + 2), 0xf1, 0xd8, 0xfc, 0x83, ...le(A + 4), 0xf1, 0xdc, 0xfc, 0x83, ...le(A + 6), 0xdf, 0xf0, 0x14];
  const unit = [0x2c, 0xc8, 0x00, 0xfb, 0x00, 0x40, 0x14, 0xfb, 0x01, 0x30, 0x0f];
  const shown = [0x1e, 0x80, 0x01, 0xdd, ...le(0x100), 0x00, 0x00, 0x2c, 0x7b, 0x05, 0x89, 0xdd];
  const image = (...parts) => { const m = new Uint8Array(4096); for (const [o, x] of parts) m.set(x, o); return m; };
  const all = [[256, store], [512, unit], [1024, shown], [1024 + 3 + 0x100, [0xfc, 0x81, ...le(A + 0x40), 0xde, 0, 0]]];
  ok(J(liveZoom(image(...all)).magnify) === J({ on: A, x: A + 2, y: A + 4, rate: A + 6, unit: 200, shown: A + 0x40 }), `the rule on its forms: ${J(liveZoom(image(...all)))}`);
  for (const k of [0, 1, 2]) ok(liveZoom(image(...all.filter((_, i) => i !== k))).magnify === undefined, `without the form ${k}: no rule`);
  for (const [k, name] of [[0, 'store'], [1, 'unit'], [2, 'shown']]) {
    let refused = '';
    try { liveZoom(image(...all, [2048, all[k][1]])); } catch (e) { refused = e.message; }
    ok(refused.includes(`2 places of the form ${name}`), `the form ${name} twice is refused: ${J(refused)}`);
  }
  return { checks, bad };
}

// one Player session through the steps, the composed picture after each as [w, h, the pixels' R, G, B, 0]
async function run(mutant, steps) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const { ycc_to_rgb } = await import('../src/lab/display.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = { steps: [] };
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
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(60); pl.run_input({ type: 'key', id, action: 'up' }); idle(400); };
    const act = { wait: (ms) => idle(+ms), scene: (preset) => { pl.run_input({ type: 'scene', change: { preset, liveview: true } }); idle(300); },
      set: (v) => { pl.run_input({ type: 'token', token: `SET:${v}` }); idle(300); }, dial: (n) => { pl.run_input({ type: 'dial', id: 'main', detents: +n }); idle(400); } };
    for (const t of steps) {
      const [k, v] = t.split(':');
      (act[k] ?? (() => key(k)))(v);
      r.steps.push({ name: t, picture: picture(), window: s.lv_window() });
    }
    r.used = pl.stand_ins_in_use();
  } catch (e) { r.error = e.stack.slice(0, 900); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

// Where the brightness of the row y crosses the middle between the chart's dark and light squares, between x0 and x1:
// pixels from the picture's middle, parts of a pixel by interpolation
function edges([w, , px], y, x0, x1) {
  const g = (x) => px[4 * (y * w + x) + 1], out = [], MID = 154;
  for (let x = x0 + 1; x < x1; x++) { const a = g(x - 1) - MID, b = g(x) - MID; if (a < 0 !== b < 0) out.push(x - 0.5 + a / (a - b) - w / 2); }
  return out;
}
// the middle and the width of the white box in the area's map (the lower right corner; its own frame left out)
function areaBox([w, h, px]) {
  let lo = Infinity, hi = -Infinity;
  for (let y = h - 160; y < h - 72; y++) for (let x = w - 130; x < w - 10; x++) { const o = 4 * (y * w + x); if (Math.min(px[o], px[o + 1], px[o + 2]) > 235) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }
  return { at: (lo + hi + 1) / 2, width: hi - lo + 1 };
}
const near = (a, b, tol) => a !== undefined && Math.abs(a - b) <= tol;

// The chart is 3 m away at 25 mm on 17.4 mm: its squares of 0.1 m are 800 * 0.1 * 25 / (17.4 * 3) = 38.3 pixels of the
// live view's 800, one edge in the middle. The rows: above the picture's middle, in the squares, clear of the marks.
const SQUARE = 800 * 0.1 * 25 / (17.4 * 3), ROW = 240, [LEFT, RIGHT] = [52, 848];
// the key that magnifies: the setting of a button and the button (3352: Magnify), by body
const LOUPE = { E143: ['set:571=3352', 'front1'], E146: ['set:571=3352', 'front1'], E147: ['set:49=3352', 'ael'] };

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

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), want = (x) => argv.length === 0 || argv.includes(x) || (x !== '--units' && argv.includes('--session'));
  let n = 0;
  for (const [flag, name, fn] of [['--units', 'the part of the sensor shown, units', lvLoupeUnits], ['--magnify', 'magnify', magnifySession]]) {
    if (!want(flag)) continue;
    const r = await fn();
    console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`);
    (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
