// The live view on the kind-2 VSC through the body's own TH API (S-SCENE with H-REQ; src/lab/display.mjs live_view and
// lv_scaled, src/fw/facts.mjs lvBank and throughApi, src/dev/vsccompose2.mjs 'IMG plane p in format 0';
// docs/model-survey.md finding 169):
//   k2lvUnits    (firmware-free) the facts are the kind-2 bodies' alone and a request packed by their layouts has its
//                coordinates where E144's, E130's and E125's attaches read them
//   k2lvSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs one of each layout and bank, each in a process
//                of its own), from the start on the TFT: live view on puts the scene in the frame, with the state's
//                first word and the channel's DMA9 at the request's start and IMG1 on; a frame composes in each of S1,
//                S2, INFO, MENU and PLAY, open and closed again, and the image plane holds the scene's many colours in
//                each step outside the menu and playback; live view off leaves it one colour. With an EVF, the
//                same on and off from a start on it. Image Aspect at 3:2, 16:9, 1:1, 3:4 and 4:3 (docs/hle-gaps/4.2.md
//                4.2.13): the scene's pixels fill the rectangle of that ratio in the middle of the display and none
//                lies outside it (by the image plane alone), 1:1 and 3:4 with a crop that starts off the 64-byte
//                boundary; on the EVF also with the finder style 1, inside record 4 of the layout table; on E125 the
//                GUI's own two lines are at the sides of the 1:1 picture. Negative controls: the mutant th-no-request
//                (the bank filled, the TH API not asked) leaves each frame as the firmware has it: on is off's, and the
//                scene's steps differ, and its frames are what the scene's pixels are told by; the mutant lv-scaled
//                (the lab's fixed 3:2 layout) fills the same rectangle at each ratio
//   node emu/test/test_k2lv.mjs [--units] [--session]          (OM_EMU_MODEL=a kind-2 body for the session)
const J = JSON.stringify;
// Image Aspect's values; 4:3, the one a camera starts with, last
export const ASPECTS = [['3:2', 2], ['16:9', 3], ['1:1', 4], ['3:4', 9], ['4:3', 1]];
// the shape of each display (X, the views the bodies' own getters give): 3:2 on the TFTs, whatever their pixels, 4:3 on
// the EVFs
const SHAPE = { tft: 3 / 2, evf: 4 / 3 };
// the rectangle [x, y, w, h] of an aspect ratio in the middle of a display, both sides even and x even, reckoned here
export function fitted(device, [W, H], name) {
  const [a, b] = name.split(':').map(Number), r = (a / b) * (W / H) / SHAPE[device], even = (v) => Math.floor(v / 2 + 1e-9) * 2;
  const w = Math.min(W, even(H * r)), h = Math.min(H, even(W / r));
  return [even((W - w) / 2), Math.floor((H - h) / 2), w, h];
}
// the box [x, y, w, h] of the pixels in which two frames of a size differ, null for none
export function changedBox([W, H, a], [, , b]) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x] !== b[y * W + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
// how many values the pixels of an image plane's frame have inside a rectangle: a black bank has one, the scene dozens.
// (A comparison with the frame of th-no-request does not tell the two: IMG1 on a black bank, 0x808000, is not
// the backdrop 0x80800b)
export function colours([W, , p], [x, y, w, h]) {
  const n = new Set();
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) n.add(p[j * W + i]);
  return n.size;
}
// the columns nearly all of one colour that the columns three to each side do not have (the GUI's vertical lines)
function lines([W, H, p]) {
  const main = Array.from({ length: W }, (_, x) => {
    const n = new Map();
    for (let y = 0; y < H; y++) n.set(p[y * W + x], (n.get(p[y * W + x]) ?? 0) + 1);
    const [v, k] = [...n].sort((a, b) => b[1] - a[1])[0];
    return k > 0.8 * H ? v : null;
  });
  return main.map((v, x) => x).filter((x) => x >= 3 && x < W - 3 && main[x] !== null && main[x - 3] !== null && main[x + 3] !== null && main[x] !== main[x - 3] && main[x] !== main[x + 3]);
}
const KEYS = ['s1', 's2', 'info', 'menu', 'play'];

export async function k2lvUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { FACTS } = await import('../src/fw/ports.mjs');
  const { MODELS } = await import('../src/fw/models.mjs');
  const { FAMILIES } = await import('../src/fw/board.mjs');
  const kind2 = Object.entries(MODELS).filter(([k, m]) => FAMILIES[m.board.family].vsc.kind === 2).map(([k]) => k).sort();
  const with_ = Object.entries(FACTS).filter(([, f]) => f.display.through).map(([k]) => k).sort();
  ok(kind2.length === 13 && J(kind2) === J(with_), `display.through on the kind-2 bodies alone: ${J(with_)}, kind 2 ${J(kind2)}`);
  const { packThRequest, ThRequest } = await import('../src/lab/display.mjs');
  const r = ThRequest.scaled(1, 0x11223344, [101, 102], [103, 104], [105, 106], [107, 108], [109, 110]);
  const at = (layout) => { const b = packThRequest(r, layout), v = new DataView(b.buffer); return Array.from({ length: 12 }, (_, k) => v.getUint16(36 + 2 * k, true)); };
  const coord = [101, 102], area = [109, 110], rest = [103, 104, 105, 106, 107, 108];
  ok(J(at({ cut: 0, area: true })) === J([0, 0, ...coord, ...area, ...rest]), `E144's layout: the coordinate at 40, its place at 56: ${J(at({ cut: 0, area: true }))}`);
  ok(J(at({ cut: 4, area: true })) === J([...coord, ...area, ...rest, 0, 0]), `E130's: at 36 and 52: ${J(at({ cut: 4, area: true }))}`);
  ok(J(at({ cut: 4, area: false })) === J([...coord, ...rest, 0, 0, 0, 0]), `E125's: at 36 and 48, without the element's size: ${J(at({ cut: 4, area: false }))}`);
  return { checks, bad };
}

async function run(device, mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const D = await import('../src/lab/display.mjs'), { areaFns } = await import('../src/lab/lvarea.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, device, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = { steps: [], crops: {}, frames: {}, images: {} };
  try {
    pl.open_session();
    const s = pl.session, c = D.DEVICE[device].channel, ch = s.lab.sim.m.devices.vsc.ch[c];
    const idle = (ms) => { const to = s.lab.lab_time() + ms * 1e6; while (s.lab.lab_time() < to) s.idle_slice(Math.min(to, s.lab.lab_time() + 50e6)); };
    // the frame's IMG1 alone: the GUI's planes follow the picture too, E148's shooting histogram, and on E125's EVF the
    // OSD level the brightness path sets
    const image = () => {
      s.lab.vsc.set_view(c, 1);
      try { const { header, words } = s.lab.compose(device, false, false); return [header.width, header.height, words]; } finally { s.lab.vsc.set_view(c, 0x3F); }
    };
    const step = (name, fn) => {
      try {
        fn();
        const f = s.frame('boundary');
        r.frames[name] = f;
        r.images[name] = image();
        r.steps.push({ name, gui: s.lab.state(), files: s.storage.files.length, size: [f[0], f[1]], sha: createHash('sha256').update(Uint32Array.from(f[2])).digest('hex').slice(0, 16),
          // the state's word, DMA9 (the plane's address) and IMG1's bit of DMA7, all of the request's start
          held: s.lv ? s.lab.sim.u32(D.IMG_STATE + D.IMG_STATE_STRIDE * c) === s.lv.start && ch.m[0x038 / 4] >>> 0 === s.lv.start && !!(ch.m[0x030 / 4] & 0x20) : null });
      } catch (e) { r.steps.push({ name, error: e.message.slice(0, 300) }); }
    };
    const key = (id) => { for (const action of ['down', 'up']) { pl.run_input({ type: 'key', id, action }); idle(80); } idle(id === 's2' ? 1500 : 500); };
    idle(5000);                                  // past the start's own redraws (E133's comes after 3 s)
    step('off', () => {});
    step('on', () => { pl.run_input({ type: 'scene', change: { liveview: true, preset: 'grey' } }); idle(500); });
    const fns = areaFns(s.lab.image);
    const set = (id, v) => { pl.run_input({ type: 'token', token: `SET:${id}=${v}` }); idle(500); };
    if (device === 'evf') step('style', () => { set(fns.finder, 1); r.style = [...s.lv.geometry.at, ...s.lv.geometry.size]; });
    if (device === 'evf') step('no style', () => set(fns.finder, 3));
    for (const [name, v] of ASPECTS) step(name, () => { set(fns.aspect, v); r.crops[name] = s.lv.geometry.crop[0] % 32; });
    if (device === 'tft' && mutant !== 'lv-scaled') for (const id of KEYS) for (const n of id[0] === 's' ? [''] : ['', ' again']) step(id + n, () => key(id));
    step('gone', () => { pl.run_input({ type: 'scene', change: { liveview: false } }); idle(500); });
    r.used = pl.stand_ins_in_use();
  } catch (e) { r.error = e.message.slice(0, 500); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

export async function k2lvSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  if (BOARD.vsc.kind !== 2) return { checks: 1, bad: [`${MODEL}: not a kind-2 body`], notes };
  const at = (x, name) => x.steps.find((t) => t.name === name) ?? {};
  for (const device of process.env.OM_EMU_K2LV_EVF === '1' ? ['tft', 'evf'] : ['tft']) {
    const r = await run(device), m = await run(device, 'th-no-request'), l = await run(device, 'lv-scaled'), who = `${MODEL} ${device}`;
    const errs = [...r.steps, ...m.steps].filter((t) => t.error);
    ok(!r.error && !m.error && !errs.length && r.steps.length === (device === 'tft' ? 11 : 5) + ASPECTS.length, `${who}: every step composes: ${r.error ?? m.error ?? J(errs)}`);
    ok(at(r, 'on').held === true && at(r, 'on').sha !== at(r, 'off').sha, `${who}: live view on, IMG1 at the request's start, changes the frame: ${J([at(r, 'off'), at(r, 'on')])}`);
    ok(r.crops['1:1'] && r.crops['3:4'], `${who}: 1:1 and 3:4 are cropped from a place past a 64-byte boundary: ${J(r.crops)}`);
    const boxes = (x) => Object.fromEntries(ASPECTS.map(([n]) => [n, x.images[n] && m.images[n] ? changedBox(x.images[n], m.images[n]) : null]));
    const want = r.frames.on ? Object.fromEntries(ASPECTS.map(([n]) => [n, fitted(device, r.frames.on, n)])) : null, got = boxes(r), fixed = boxes(l);
    ok(J(got) === J(want), `${who}: the scene fills the rectangle of each aspect ratio and nothing else: ${J(got)}, want ${J(want)}`);
    // the image plane's colours inside the rectangle of a step's aspect ratio (4:3 but in those steps), null without a frame
    const seen = (name) => (r.images[name] && r.frames.on ? colours(r.images[name], fitted(device, r.frames.on, ASPECTS.some(([n]) => n === name) ? name : '4:3')) : null);
    ok(!l.error && fixed['3:2'] && new Set(Object.values(fixed).map((b) => J(b))).size === 1, `${who}, the mutant lv-scaled: one rectangle at every ratio: ${l.error ?? J(fixed)}`);
    if (device === 'evf') {
      const b = r.images.style && m.images.style ? changedBox(r.images.style, m.images.style) : null, [W, H] = r.frames.on ?? [0, 0];
      ok(b && J(b) === J(r.style) && b[2] < W && b[3] < H && Math.abs(b[2] / b[3] - 4 / 3) < 0.01, `${who}: at the finder style 1 the scene is 4:3 inside the display, leaving room for the shooting data: ${J(b)}, H-REQ's ${J(r.style)}`);
    }
    if (MODEL === 'E125' && device === 'tft') {
      const [x, , w] = want['1:1'], g = m.frames['1:1'] ? lines(m.frames['1:1']) : [];
      ok(J(g) === J([x - 1, x, x + w - 1, x + w]), `${who}: the GUI's own lines at 1:1 are at the picture's sides: ${J(g)}, the picture from ${x} to ${x + w}`);
    }
    // (the picture S2 takes: the steps after it look at a live view a shot has interrupted)
    if (device === 'tft') for (const [x, n] of [[r, ''], [m, ', th-no-request']]) ok(at(x, 's1').files === 0 && at(x, 's2').files === 1, `${who}${n}: S2 puts one picture on the card: ${at(x, 's1').files}, then ${at(x, 's2').files}`);
    const lost = r.steps.filter((t) => t.held === false);
    ok(!lost.length, `${who}: IMG1 keeps the request's start in every step: ${J(lost)}`);
    ok(seen('gone') === 1 && at(r, 'gone').held === null, `${who}: live view off takes the scene away: ${seen('gone')} colours of the image plane left, ${J(at(r, 'gone'))}`);
    ok(r.used?.includes('S-SCENE') && r.used.includes('H-REQ') && !r.used.includes('S-K3IMG'), `${who}: S-SCENE and H-REQ listed in use: ${J(r.used)}`);
    ok(at(m, 'on').sha === at(m, 'off').sha && at(m, 'on').sha === at(r, 'off').sha && at(m, 'on').held === false,
      `${who}, the mutant th-no-request: live view on leaves the frame as it was: ${J([at(m, 'off'), at(m, 'on')])}`);
    // (the EVF's session has no key steps)
    const scene = ['on', ...ASPECTS.map(([n]) => n), ...(device === 'tft' ? ['s1', 's2', 'info', 'info again', 'menu again', 'play again'] : [])].map((n) => [n, seen(n)]);
    ok(scene.every(([, n]) => n > 20), `${who}: the scene is in the image plane in each step outside the menu and playback: its colours ${J(scene)}`);
    notes.push(`${who}: the image plane's colours ${J(scene)}`);
    notes.push(`${who}: ${J(r.steps)}`, `${who}, th-no-request: ${J(m.steps)}`);
  }
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  for (const [flag, what, fn] of [['--units', 'the TH request\'s layouts', k2lvUnits], ['--session', 'live view on the kind-2 VSC', k2lvSession]]) {
    if (!all && !argv.includes(flag)) continue;
    const r = await fn();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    if (process.argv.includes('-v')) (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
