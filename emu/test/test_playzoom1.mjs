// Playback's enlarged view where the lab runs no play module (control camapp 1: the 16 bodies without the native one,
// and E143, E146 and E147 by --camapp 1): S-PLAYSEQ and S-PLAYCOMP answer the GUI's requests by src/lab/playzoom.mjs
// and S-PLAYVIEW draws the part (docs/hle-gaps/4.8.md 4.8.48):
//   zoomArithmetic   (no session) playzoom.mjs against records of E143's native play module (camapp 3, X, read at the
//                    returns of getEnlargeInfo and getZoomFrame on a 900 x 600 view): pictures of 3:2, 4:3, 16:9, 1:1
//                    and portrait shape at two to fourteen times, moved. Its step table is the test's own
//   playZoomStandInSession  one picture of 1600 x 1200 (H-TESTFRAME: the test's frame, every 8 x 8 block apart from its
//                    neighbours), PLAY, then the enlargement by the body's own controls (the main dial, else the zoom
//                    lever). MAIN+1 or T enters ID_ST_ZOOM_MODE2 (the TGs: ID_ST_ZOOM_MODE1) at two times, again goes to three, RIGHT and DOWN move
//                    the part, MAIN-1 or W goes back to two times and to ID_ST_DISP_SIMPLE. After each step the record
//                    the GUI's converter reads (0x50b6f751's place) holds the native module's numbers for that step,
//                    and the composite of IMG1 alone is the part of the card's file they name, at that scale; the
//                    last one is PLAY's own. On the bodies with a touch bar (TOUCH_BAR) a touch at its middle goes to
//                    six times, record and picture alike.
//                    From INFO's detail view, entered again from the index view, the first step is the same (E133 has
//                    no key back), and on E143 on the EVF it is the native module's there.
//                    The zoom frame, where a button's functions have it (FRAME_FUNCTIONS; not on the E118 family, the TGs,
//                    E133, E140 and E142): the button puts a frame on the whole picture for the magnification used
//                    last (ten times before any, X), RIGHT and DOWN move it, MAIN+1 makes it one for three times, the button enlarges at its place, and OK leaves; each answer of
//                    getZoomFrame and the record after it are the native module's for those keys. On the E118 family OK
//                    in the enlarged view asks for the next face: refused by the module in a picture without one, the
//                    view stays and goes on taking keys.
//                    Controls: with moveZoomFrame not answered the frame stays at the centre; with the refusal's result
//                    left out the GUI stays in ID_ST_IMAGE_SCROLLING; with the part left out of S-PLAYVIEW the picture is PLAY's, and not the part; with
//                    getEnlargeInfo not answered, as before 4.8.48 (the result 0, the record as it was), the GUI stays
//                    in ID_ST_DISP_SIMPLE
//   node emu/test/test_playzoom1.mjs    (OM_EMU_MODEL=E144 etc. for the other bodies)
import { fileURLToPath } from 'node:url';
import * as zoom from '../src/lab/playzoom.mjs';

const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', TFT = 2, VIEW_IMG = 1, VIEW_ALL = 0x3f;
const PICTURE = [1600, 1200], BLOCK = 8;
// the share of the pixels compared that may differ: on E143 the view mask leaves IMG1 alone (X, 0); on the other
// display controllers the GUI's label, arrows and touch bar stay in the composite (X on E144: 0.3 to 2.1%, at the
// label's and an arrow's place where looked at)
const SYMBOLS = { E143: 0.001 }, SYMBOLS_OTHER = 0.04;
// the native module's record at each step of the session on E143 (X): picture, centre and size of the part
const NATIVE = { 2: [1600, 1200, 800, 600, 900, 600], 3: [1600, 1200, 800, 600, 600, 400],
  right: [1600, 1200, 832, 600, 600, 400], down: [1600, 1200, 832, 626, 600, 400] };
// two times on a 4:3 display, E143's EVF, on the native module (X)
const EVF_TWO = [1600, 1200, 800, 600, 800, 600];
// the touch bar's six times by the same arithmetic (I: E143 has no touch bar)
const SIX = [1600, 1200, 800, 600, 300, 200];
// the bodies whose zoom is a lever, by keys (no main dial; their GUI's enlarged view is ID_ST_ZOOM_MODE1, X); those
// with a touch bar in playback that this test touches; E132's start prompt. E133's main dial changes the picture: its Fn
// key enlarges, OK goes back to the single frame at once, and no key was found that goes back one step (X)
const LEVER = new Set(['E145', 'E129', 'E132']), TOUCH_BAR = new Set(['E144', 'E139', 'E122']);
const START_KEYS = { E132: ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'] };

// the functions of a button that show the zoom frame in playback (D: the ids of a button's list, X in the frame), the
// newer bodies' and the older ones'; the bodies whose OK in the enlarged view asks for the next face
const FRAME_FUNCTIONS = [3352, 2274], FACE_KEY = new Set(['E118', 'E120', 'E122']);
// the bodies on which no button has either function (the frame's part is not run there, and must be on the others)
const NO_FRAME = new Set(['E118', 'E120', 'E122', 'E129', 'E132', 'E145', 'E133', 'E140', 'E142']), PRESSES = 8;
// getZoomFrame's answers of E143's native module (camapp 3, X) at each key: the frame's part in the picture, and its
// place on a 900 x 600 display; then the enlarged view's record at that place
const FRAMES = [[null, [800, 600, 900, 600, 450, 300, 450, 300]], ['right', [835, 600, 900, 600, 467, 300, 450, 300]], ['right', [870, 600, 900, 600, 485, 300, 450, 300]],
  ['down', [870, 630, 900, 600, 485, 315, 450, 300]], ['main_dial:+1', [900, 626, 600, 400, 500, 313, 300, 200]]];
const AT_FRAME = [1600, 1200, 900, 626, 600, 400];
// the same where nothing was enlarged before: RIGHT twice and DOWN at ten times, then MAIN+1 for fourteen
const FRAME_TEN = [[831, 612, 180, 120, 465, 306, 90, 60], [832, 612, 128, 85, 466, 306, 64, 42]];

// [picture, magnification, steps x, y, getEnlargeInfo's centre and size, getZoomFrame's eight numbers], X on E143
const RECORDS = [
  [[1920, 1080], 2, 1, 1, [1008, 562, 960, 640], [1008, 562, 960, 640, 472, 310, 450, 300]],
  [[1920, 1080], 3, 2, 1, [1044, 561, 640, 426], [1045, 561, 640, 426, 489, 309, 300, 199]],
  [[1366, 770], 2, 1, 1, [717, 400, 682, 455], [717, 400, 683, 455, 472, 309, 450, 300]],
  [[1366, 770], 5, 4, 2, [754, 404, 272, 182], [755, 404, 273, 182, 497, 312, 179, 120]],
  [[1000, 1000], 2, 1, 0, [511, 500, 750, 500], [512, 500, 750, 500, 457, 300, 450, 300]],
  [[1000, 1000], 5, 4, 3, [546, 540, 300, 200], [546, 540, 300, 200, 477, 324, 180, 120]],
  [[1000, 1000], 14, 7, 3, [569, 531, 106, 71], [569, 531, 107, 71, 491, 318, 64, 42]],
  [[2592, 1944], 5, 4, 4, [1429, 1075, 582, 388], [1430, 1075, 583, 388, 491, 331, 179, 119]],
  [[2592, 1944], 10, 7, 4, [1475, 1049, 290, 194], [1475, 1049, 291, 194, 505, 323, 89, 59]],
];
const u16s = (b) => Array.from({ length: b.length >> 1 }, (_, k) => b[2 * k] | b[2 * k + 1] << 8);

export function zoomArithmetic() {
  const bad = [], view = [900, 600], limits = { 1: 1, 2: 10, 3: 15, 5: 30, 7: 30, 10: 45, 14: 45 };
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [size, mag, x, y, info, frame] of RECORDS) {
    const z = { mag, pos: [x, y] }, limit = [limits[mag], limits[mag]], [[at, rect], [cat, can], [sat]] = zoom.enlargeRecord(view, size, z, limit, 56), got = u16s(rect);
    ok(at === 4 && cat === 24 && sat === 56 && can.length === 32 && same(got, [...size, ...info]), `getEnlargeInfo ${size.join('x')} at ${mag} times, ${x},${y}: ${got}, the native module's ${info}`);
    const f = u16s(zoom.zoomFrame(view, size, z, limit));
    ok(same(f, [...frame, 0, 0]), `getZoomFrame ${size.join('x')} at ${mag} times, ${x},${y}: ${f}, the native module's ${frame}`);
  }
  // the steps on a change of magnification, their limit, and the directions left at an edge
  const z2 = { mag: 2, pos: [10, -9] }, z3 = zoom.zoomTo(z2, [10, 10], 3, [15, 15]);
  ok(same(z3, { mag: 3, pos: [15, -13] }), `two to three times at 10,-9: ${JSON.stringify(z3)}`);
  ok(same(zoom.zoomMove(z3, [15, 15], 4), z3) && same(zoom.zoomMove(z3, [15, 15], 1).pos, [15, -14]) && zoom.zoomMove(z3, [15, 15], 5) === null, 'a move stops at the limit, and a fifth direction is none');
  // the joystick's diagonals, each axis to its own limit (X, E143)
  ok(same([20, 21, 22, 23].map((d) => zoom.zoomMove({ mag: 3, pos: [2, -2] }, [15, 15], d).pos), [[3, -3], [1, -3], [3, -1], [1, -1]])
    && same(zoom.zoomMove({ mag: 2, pos: [10, 0] }, [10, 10], 20).pos, [10, -1]), 'a diagonal moves both axes, or the one that can');
  // the frame for another magnification than its own, as the native module answers MAIN+1 in it
  const f10 = { mag: 10, pos: [2, 1] }, f14 = zoom.zoomTo(f10, [45, 45], 14, [45, 45]);
  ok(same([f10, f14].map((f) => u16s(zoom.zoomFrame(view, PICTURE, f, [45, 45])).slice(0, 8)), FRAME_TEN), `the frame at ten and fourteen times: ${JSON.stringify(f14)}`);
  const can = (st) => u16s(zoom.enlargeRecord(view, PICTURE, z3, [15, 15], st)[1][1]).filter((_, k) => !(k & 1));
  ok(same(can(56), [1, 1, 1, 0, 1, 1, 1, 1]) && same(can(40), [1, 1, 1, 0]), `at the right edge: ${can(56)}, without the diagonals ${can(40)}`);
  // the table: two rows of the test's own; none holds 25 times
  const mem = new Uint8Array(64), put = (o, ...v) => v.forEach((n, k) => { mem[o + 2 * k] = n & 0xff; mem[o + 2 * k + 1] = n >> 8 & 0xff; });
  put(0, 10, 10, 32, 0); put(8, 11, 200, 36, 0); put(32, 1, 1, 7, 9);
  const row = (m) => zoom.zoomLimit((at, n) => mem.subarray(at, at + n), { table: 0, rows: 2 }, m);
  ok(same([row(1), row(2), row(20), row(25)], [[1, 1], [7, 9], [7, 9], null]), `the step table: ${JSON.stringify([row(1), row(2), row(20), row(25)])}`);
  return { checks, bad };
}

function testFrame([w, h]) {
  return [w, h, Array.from({ length: h }, (_, y) => {
    const r = new Uint8Array(2 * w), v = Math.floor(y / BLOCK);
    for (let x = 0; x < w; x++) { r[2 * x] = 30 + ((Math.floor(x / BLOCK) * 37 + v * 59) % 190); r[2 * x + 1] = 128; }
    return r;
  })];
}

export async function playZoomStandInSession() {
  const bad = [];
  let checks = 0, s = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const { A, MODEL } = await import('../src/fw/model.mjs');
  const { openSession } = await import('../host/session.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const { decodeJpeg } = await import('../refs/jpeg.mjs');
  try {
    let last = null;
    s = await openSession({ model: MODEL, nvram: 'off', camapp: '1', goOn: true, tokens: [], say() {}, onRecord(r) { last = r; } });
    const ses = (s.player ?? s.pl).session, lab = ses.lab, sim = lab.sim, ca = ses.camapp;
    const step = async (...tokens) => { let r; for (const t of tokens) { r = (await s.step(t)) ?? last; if (r.ok === false) throw new Error(`${t}: ${r.error}`); } return r.gui; };
    // the key pressed until the GUI is in the enlarged view, or out of it
    const until = async (token, want) => {
      let gui = await step('wait:100');
      for (let k = 0; k < PRESSES && gui.includes('ZOOM_MODE') !== want; k++) { await step(token); gui = await step('wait:100'); }
      if (gui.includes('ZOOM_MODE') !== want) throw new Error(`${token} pressed ${PRESSES} times: ${gui}, ${want ? 'not' : 'still'} in the enlarged view`);
    };
    const frame = testFrame(PICTURE);
    ses.picture_frame = () => frame;                                                  // H-TESTFRAME
    const records = [];
    lab.observe(A(0x50B6F751), (l, r) => records.push(u16s(sim.read((r.a1 >>> 0) + 4, 12))), 'test enlarge converter');
    // IMG1 alone, its luma, and how many of its pixels are not the file's at the place a part puts them (between
    // the least and the most of the file's five by five there: the plane's own scaler mixes neighbours), the navigator's
    // place left out
    const plane = () => {
      lab.vsc.set_view(TFT, VIEW_IMG);
      const e = lab.compose('tft', false, false);
      lab.vsc.set_view(TFT, VIEW_ALL);
      if (e.status !== 'NONE') throw new Error(`composite ${e.status}`);
      return { w: e.header.width, h: e.header.height, y: Uint8Array.from(e.words, (v) => v & 0xff) };
    };
    const ZOOM = `SS_PLAY_SINGLE/ID_ST_ZOOM_MODE${LEVER.has(MODEL) ? 1 : 2}`, WANT = NATIVE;
    const [plus, minus] = LEVER.has(MODEL) ? ['zoom_up', 'afon'] : MODEL === 'E133' ? ['custom_key', 'ok'] : ['main_dial:+1', 'main_dial:-1'];
    await step(...(START_KEYS[MODEL] ?? []), 'scene:on', 'wait:500', 's1', 's2', 'wait:1000');
    const gui0 = await step('play', 'wait:600');
    const im = ca.images.at(-1), st = ses.storage, vol = openVolume((lba, n) => st.card.read(lba, n));
    const pic = decodeJpeg(vol.data(vol.find(im.file.path.slice(3).replaceAll('\\', '/')))), Y = pic.components[0], one = plane();
    const wrong = (p, [, , cx, cy, w, h]) => {
      const nav = ca.play_nav ?? [0, 0, 0, 0], [vw, vh] = ca.play_view, inNav = (x, y) => Math.abs((x + 0.5) * vw / p.w - nav[0]) <= nav[2] / 2 + 2 && Math.abs((y + 0.5) * vh / p.h - nav[1]) <= nav[3] / 2 + 2;
      let n = 0, all = 0;
      for (let y = 0; y < p.h; y += 3) for (let x = 0; x < p.w; x += 3) {
        if (inNav(x, y)) continue;
        const u = Math.floor(cx - w / 2 + (x + 0.5) * w / p.w), v = Math.floor(cy - h / 2 + (y + 0.5) * h / p.h);
        let lo = 255, hi = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const f = Y.samples[Math.min(PICTURE[1] - 1, Math.max(0, v + dy)) * Y.width + Math.min(PICTURE[0] - 1, Math.max(0, u + dx))];
          lo = Math.min(lo, f); hi = Math.max(hi, f);
        }
        const got = p.y[y * p.w + x];
        all++; if (got < lo - 3 || got > hi + 3) n++;
      }
      return n / all;
    };
    const most = SYMBOLS[MODEL] ?? SYMBOLS_OTHER, asPlay = (p) => p.y.reduce((n, v, k) => n + (Math.abs(v - one.y[k]) > 3 ? 1 : 0), 0) / p.y.length < most;
    ok(gui0 === SINGLE && pic.width === PICTURE[0] && pic.height === PICTURE[1], `${MODEL}: PLAY ${gui0}, a file of ${pic.width} x ${pic.height}`);
    const check = async (token, want, name) => {
      records.length = 0;
      const gui = await step(token), p = plane(), off = wrong(p, want), play = wrong(one, want);
      ok(gui === ZOOM && same(records.at(-1), want) && off < most && play > 0.5,
        `${MODEL}: ${name} (${token}): ${gui}, the record ${records.at(-1)}, wanted ${want}; ${(100 * off).toFixed(2)}% of the pixels are not that part of the file (of PLAY's picture ${(100 * play).toFixed(0)}%)`);
    };
    await check(plus, WANT[2], 'two times');
    await check(plus, WANT[3], 'three times');
    await check('right', WANT.right, 'RIGHT');
    await check('down', WANT.down, 'DOWN');
    if (minus !== 'ok') await check(minus, WANT[2], 'back to two times');
    // back in the single frame the GUI asks no record: the one before it is two times'
    const back = await step(minus);
    ok(back === SINGLE && asPlay(plane()), `${MODEL}: ${minus} again: ${back}, PLAY's picture`);
    if (TOUCH_BAR.has(MODEL)) {
      await step('touch:360,240', 'wait:500');
      await check('touch:690,240', SIX, 'the touch bar\'s middle, six times');
      let gui = ZOOM;
      for (let k = 0; k < 8 && gui === ZOOM; k++) gui = await step(minus);
      if (gui !== SINGLE) gui = await step('touch:360,240', 'wait:500');            // the first touch took the display off
      ok(gui === SINGLE, `${MODEL}: ${minus} back from six times: ${gui}`);
    }
    // the controls: the part left out of the drawing; getEnlargeInfo not answered
    const draw = ses.scene_playview;
    ses.scene_playview = (view, size) => draw.call(ses, view, size);
    const g1 = await step(plus), p1 = plane();
    ok(g1 === ZOOM && asPlay(p1) && wrong(p1, WANT[2]) > 0.5, `${MODEL}: control, the part not drawn: ${g1}, the picture is PLAY's`);
    ses.scene_playview = draw;
    await step(minus);
    ca.zoom_image = () => null;
    const g0 = await step(plus);
    ok(g0 === SINGLE, `${MODEL}: control, getEnlargeInfo not answered: ${g0}`);
    delete ca.zoom_image;
    if (minus !== 'ok') {
      delete ses.picture_frame;                                                       // (the index view asks frames of its cells' sizes)
      const detail = await step('info'), index = await step(minus), again = await step(plus);
      ses.picture_frame = () => frame;
      ok(/_DETAIL$/.test(detail) && /_INDEX_DISPLAY$/.test(index) && again === detail, `${MODEL}: INFO, the index view and back: ${detail}, ${index}, ${again}`);
      await check(plus, WANT[2], 'two times from the detail view');
      ses.opts.mutant = 'zoom-picture-place';                                        // the request's rectangle for the display
      records.length = 0;
      await step(plus);
      ok(records.length > 0 && !same(records.at(-1), WANT[3]), `${MODEL}, the mutant zoom-picture-place: the record ${records.at(-1)}, not ${WANT[3]}`);
      ses.opts.mutant = undefined;
    }
    // the zoom frame
    const { functionButton } = await import('../host/walk.mjs'), button = LEVER.has(MODEL) || minus === 'ok' ? null : await functionButton(s), fn = FRAME_FUNCTIONS.find((v) => button?.values.includes(v));
    ok((fn !== undefined) === !NO_FRAME.has(MODEL), `${MODEL}: the zoom frame's function on a button: ${button ? `${button.key}, setting ${button.setting}, ${button.values.length} values` : 'no button'}, ${fn ?? 'none'}`);
    if (fn !== undefined) {
      await until(minus, false);
      ses.picture_frame = () => frame;
      const answers = [], answer = ca.zoom_answer.bind(ca), RES = A(0x60360C88), FRAME = 'SS_PLAY_SINGLE/ID_ST_ZOOM_FRAME', scale = ca.play_view[0] / 900;
      ca.zoom_answer = (p) => { const r = answer(p); if (p.sync === 342 && r) answers.push(u16s(sim.read(sim.u32(RES) >>> 0, 20))); return r; };
      await step(`SET:${button.setting}=${fn}`);
      for (const [token, want] of FRAMES) {
        const gui = await step(token ?? button.key), got = answers.at(-1) ?? [];
        ok(gui === FRAME && same(got.slice(0, 4), want.slice(0, 4)) && (scale !== 1 || same(got.slice(0, 8), want)) && got[8] === 0,
          `${MODEL}: the zoom frame (${token ?? button.key}): ${gui}, ${got}, the native module's ${want}`);
      }
      records.length = 0;
      const gui = await step(button.key);
      ok(gui === ZOOM && same(records.at(-1), AT_FRAME), `${MODEL}: the frame enlarged: ${gui}, the record ${records.at(-1)}, wanted ${AT_FRAME}`);
      const left = await step('ok'), again = await step(button.key, 'main_dial:-1');
      ok(!left.includes('ZOOM') && again === FRAME && same(answers.at(-1).slice(0, 4), FRAMES[0][1].slice(0, 4)), `${MODEL}: OK, and the frame again: ${left}, ${again}, ${answers.at(-1)}, wanted the centre's`);
      ca.move_frame = () => false;
      await step('right');
      ok(same(answers.at(-1).slice(0, 4), FRAMES[0][1].slice(0, 4)), `${MODEL}: control, moveZoomFrame not answered: ${answers.at(-1)}`);
      delete ca.move_frame; delete ca.zoom_answer;
      await step('ok', plus, plus);
    }
    if (FACE_KEY.has(MODEL)) {
      await until(plus, true);
      const place = () => ca.play_zoom.pos.join(), at = place(), face = await step('ok'), stays = place(), moved = await step('right');
      ok(face === ZOOM && stays === at && moved === ZOOM && place() !== at, `${MODEL}: OK asks for a face in a picture without one: ${face} at ${stays} (${at}), then RIGHT ${moved} to ${place()}`);
      const refuse = ca.scroll_face;
      ca.scroll_face = function (p) { const r = refuse.call(this, p); this.play_result = 0; return r; };
      const stuck = await step('ok');
      ok(/ID_ST_IMAGE_SCROLLING$/.test(stuck), `${MODEL}: control, the refusal's result left out: ${stuck}`);
    }
    if (MODEL === 'E143') {
      await step(minus, minus, 'eye', 'wait:500');
      records.length = 0;
      const gui = await step(plus);
      ok(gui === ZOOM && same(records.at(-1), EVF_TWO), `${MODEL}: two times on the EVF: ${gui}, the record ${records.at(-1)}, wanted ${EVF_TWO}`);
    }
  } catch (e) { bad.push(`${MODEL}: ${e.message.slice(0, 800)}`); }
  finally { await s?.close(); }
  return { checks, bad };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { MODEL } = await import('../src/fw/model.mjs');
  let bad = 0;
  for (const [name, r] of [['the arithmetic', zoomArithmetic()], [MODEL, await playZoomStandInSession()]]) {
    console.log(`playback's enlarged view without the play module (${name}): ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
