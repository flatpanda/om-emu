// C3D on the OM-1's board (src/lab/c3dtask.mjs, docs/hle-gaps/4.2.md 4.2.19): the module that has the GPU draw the GUI's
// wheels, dials and lines, its task native and CPU 1's part in the lab
//   c3dDrawUnits  (no firmware) src/lab/c3ddraw.mjs: Live GND's place by the firmware's formulas, its line and marker on
//                 a surface with a made sprite table (the line through the marker, turned by the angle, mirrored; the
//                 sprite's first row the lowest), a pixel over nothing and over another; without the sprite, and for a
//                 kind it has no drawing of, no picture
//   c3dRuleUnits  (the blocks of E143, E146 and E147, and E118's where it is unpacked) src/fw/facts.mjs c3dModule and
//                 c3dSprites against the addresses read in the disassembly; undefined on E118. Controls: a second copy
//                 of a look-up and a changed form are refused
//   c3dSession    (the process's model: E143, E146 or E147) requests sent to C3D's queue in a play session as the GUI
//                 sends them: a START of kind 5, which the firmware's gate refuses, answers 0 and leaves the module idle
//                 with nothing drawn; kind 1's UPDATEs are drawn into START's two buffers in turn, the first one first,
//                 each cleared whole, and the drawn buffer's word follows; one of another kind draws nothing; END makes
//                 the module idle, and a START after it begins with the first buffer again; a START while a drawing
//                 is on waits for its END. Control: with the lab's turn held the word does not change
//   node emu/test/test_c3d.mjs [--draw] [--rules] [--session]       (OM_EMU_MODEL=E146, E147 for the other bodies)
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(new URL('../../', import.meta.url).pathname);
const h = (x) => '0x' + (x >>> 0).toString(16), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

// the module's words and the sprite tables (D, tools/mn10300dis.sh: the functions named at the rules)
const WORDS = {
  E143: { drawn: 0x62b28be8, status: 0xa320b1f0, device: 0xa320b1ec, width: 0xa320b1e8, height: 0xa320b1ea, layer: 0x62b28bd0, buffers: 0xa320b110 },
  E146: { drawn: 0x62b80db4, status: 0xa320f1e8, device: 0xa320f1e4, width: 0xa320f1e0, height: 0xa320f1e2, layer: 0xa341ecc4, buffers: 0xa320f104 },
  E147: { drawn: 0x62b7a2ac, status: 0xa320e838, device: 0xa320e834, width: 0xa320e830, height: 0xa320e832, layer: 0xa3405af4, buffers: 0xa320e778 },
};
const SPRITES = {
  E143: { sets: 0x612b2a18, count: 9, rects: 0x612b2910, lists: 0x612b2b10, listCount: 9 },
  E146: { sets: 0x612cb0ec, count: 10, rects: 0x612cafd4, lists: 0x612cb1f4, listCount: 10 },
  E147: { sets: 0x612e07c4, count: 11, rects: 0x612e055c, lists: 0x612e090c, listCount: 21 },
};
const LOOKUPS = { E143: 0x101ce87, E146: 0x1027141, E147: 0x103070e };
const FORMS = { E143: 0x101d985, E146: 0x1027c99, E147: 0x103106e };   // the drawn-buffer function in the block

export async function c3dDrawUnits() {
  const t = tester('C3D pictures'), { ok } = t;
  const { Surface, Sprites, drawPicture, liveGndPlace } = await import('../src/lab/c3ddraw.mjs');
  const param = (x, y, angle, mirror) => new Uint8Array([x & 0xFF, y & 0xFF, angle & 0xFF, angle >> 8, mirror, 0]);
  // the places by hand: W (X + 60) / 120, (600 - H + 1) + (H - 1) (60 - Y) / 120, each quotient cut
  for (const [p, w, hh, want] of [[param(0, 0, 0, 0), 800, 600, { x: 400, y: 300, turn: 90, sprite: [380, 280] }], [param(30, -20, 45, 0), 800, 600, { x: 600, y: 400, turn: 45, sprite: [580, 380] }],
    [param(30, -20, 45, 1), 800, 600, { x: 200, y: 400, turn: -225, sprite: [180, 380] }], [param(-7, 11, 359, 0), 640, 480, { x: 282, y: 316, turn: -269, sprite: [262, 296] }]]) {
    ok(same(liveGndPlace(p, w, hh, 600), want), `the place of ${p} on ${w} x ${hh}: ${JSON.stringify(liveGndPlace(p, w, hh, 600))}, want ${JSON.stringify(want)}`);
  }
  // pixels: alpha, B, G, R
  const s = new Surface(2, 2);
  s.blend(0, 0, 200, 100, 50, 0.5); s.blend(1, 1, 0, 0, 0, 1); s.blend(1, 1, 255, 255, 255, 0.25); s.blend(2, 0, 9, 9, 9, 1);
  ok(same([...s.px], [0, 0, 0, 0, 255, 64, 64, 64, 128, 50, 100, 200, 0, 0, 0, 0]), `two pixels: ${[...s.px]}`);
  // a table with sprite 349 in set 9 at (8, 0) of a 64 x 64 atlas 3: opaque, its colour the row and the column
  const mem = new Uint8Array(0x400), dv = new DataView(mem.buffer), AT = { sets: 0, rects: 0x80, lists: 0x100, entries: 0x200, rect: 0x240, rows: 0x280 };
  dv.setUint32(AT.sets + 72, AT.entries, true); dv.setUint16(AT.sets + 76, 1, true);
  dv.setUint32(AT.entries, 349, true); dv.setUint32(AT.entries + 4, 3 << 16 | 1, true);
  dv.setUint32(AT.rects + 24, AT.rect, true); [8, 0, 40, 40].forEach((x, k) => dv.setUint16(AT.rect + 8 + 2 * k, x, true));
  dv.setUint32(AT.lists + 72, AT.rows, true); dv.setUint16(AT.lists + 76, 1, true); [3, 64, 64].forEach((x, k) => dv.setUint16(AT.rows + 2 * k, x, true));
  const atlas = new Uint8Array(4 * 64 * 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) atlas.set([255, 1, y, x], 4 * (64 * y + x));
  const sprites = (record) => new Sprites({ sets: AT.sets, count: 10, rects: AT.rects, lists: AT.lists, listCount: 10 }, (a, n) => mem.subarray(a, a + n), record);
  const all = sprites((id) => (id === 3 ? atlas : null)), layer = { w: 800, h: 600 };
  const draw = (...p) => { const px = drawPicture(9, param(...p), 800, 600, layer, all); return { px, alpha: (x, row) => px[4 * (800 * row + x)], at: (x, row) => [...px.subarray(4 * (800 * row + x), 4 * (800 * row + x) + 4)] }; };
  const flat = draw(0, 0, 0, 0), near = (a, b) => a.every((x, k) => Math.abs(x - b[k]) <= 1);       // (half a pixel each side)
  ok([10, 379, 420, 799].every((x) => near([298, 299, 300, 301].map((y) => flat.alpha(x, y)), [0, 128, 128, 0])) && same(flat.at(10, 299).slice(1), [255, 255, 255]), `angle 0: a level white line: ${[298, 299, 300, 301].map((y) => flat.at(10, y))}`);
  ok(same(flat.at(380, 319), [255, 1, 0, 8]) && same(flat.at(419, 280), [255, 1, 39, 47]) && flat.alpha(379, 319) === 0, `the marker's lower left and upper right: ${flat.at(380, 319)}, ${flat.at(419, 280)}`);
  const upright = draw(0, 0, 90, 0);
  ok(near([398, 399, 400, 401].map((x) => upright.alpha(x, 5)), [0, 128, 128, 0]), 'angle 90: an upright line');
  // turned by 20 degrees the left end is higher; 30 to the right and mirrored it is the picture's mirror image, but for
  // the marker, which is drawn as it is
  const middle = (d, x) => { let sum = 0, n = 0; for (let y = 0; y < 600; y++) { sum += y * d.alpha(x, y); n += d.alpha(x, y); } return n ? sum / n + 0.5 : null; };
  const tilt = draw(0, 0, 20, 0), rise = (middle(tilt, 700) - middle(tilt, 100)) / 600;
  ok(Math.abs(rise - Math.tan(20 * Math.PI / 180)) < 0.002 && Math.abs((middle(tilt, 100) + middle(tilt, 699)) / 2 - 300) < 0.5, `angle 20: the line falls by ${rise} a pixel to the right, through the marker's middle`);
  const one = draw(30, 10, 20, 0), two = draw(30, 10, 20, 1);
  let off = 0, seen = 0;
  for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) if (Math.abs(x - 600) > 21 || Math.abs(y - 350) > 71) { seen += one.alpha(x, y) > 0; off += Math.abs(one.alpha(x, y) - two.alpha(799 - x, y)) > 1; }
  ok(off === 0 && seen > 700 && middle(one, 100) !== middle(two, 100), `mirror: ${off} of ${seen} line pixels are not the mirror image`);
  // no sprite, no picture
  ok(drawPicture(9, param(0, 0, 0, 0), 800, 600, layer, sprites(() => null)) === null && drawPicture(9, param(0, 0, 0, 0), 800, 600, layer, null) === null, 'without the atlas: no picture');
  ok(drawPicture(9, param(0, 0, 0, 0), 800, 600, layer, sprites(() => atlas.subarray(0, 8192))) === null, 'with an atlas too short: no picture');
  ok(drawPicture(10, new Uint8Array(52), 928, 600, layer, all) === null, 'a kind without a drawing: no picture');
  return { checks: t.checks, bad: t.bad };
}

export async function c3dRuleUnits() {
  const t = tester('C3D rules'), { ok } = t;
  const { c3dModule, c3dSprites } = await import('../src/fw/facts.mjs');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const skipped = [], thrown = (fn) => { try { fn(); return null; } catch (e) { return e.message; } };
  for (const m of ['E143', 'E146', 'E147', 'E118']) {
    const file = path.join(REPO, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { skipped.push(m); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), got = c3dModule(img);
    ok(same(got, WORDS[m]), `${m}: the words ${JSON.stringify(got, (k, v) => (typeof v === 'number' ? h(v) : v))}`);
    ok(same(c3dSprites(img), SPRITES[m]), `${m}: the sprite tables ${JSON.stringify(c3dSprites(img), (k, v) => (typeof v === 'number' ? h(v) : v))}`);
    if (!WORDS[m]) continue;
    const at = FORMS[m], c = img.slice();
    c[at + 29] ^= 4;                                       // it answers another word than the one it hands to the hook
    ok(/answers one word/.test(thrown(() => c3dModule(c)) ?? ''), `control, ${m}: another answer: ${thrown(() => c3dModule(c))}`);
    c.set(img); c[at + 36 + 6] = 1;                        // the status question in another form
    ok(/no status question/.test(thrown(() => c3dModule(c)) ?? ''), `control, ${m}: another status question: ${thrown(() => c3dModule(c))}`);
    c.set(img); c.copyWithin(0x1000, LOOKUPS[m], LOOKUPS[m] + 0x83);
    ok(/2 sprite look-ups and 1 atlas loads/.test(thrown(() => c3dSprites(c)) ?? ''), `control, ${m}: a second look-up: ${thrown(() => c3dSprites(c))}`);
  }
  return { checks: t.checks, bad: t.bad, skipped };
}

export async function c3dSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} C3D`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SYNC_SEND, OLYQEWR } = await import('../src/lab/display.mjs');
  const { pack } = await import('../src/util/bytes.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'off', out: '<out>', no_wait_on_error: true, debug_api: true, device: 'tft' }, env);
  const START = 0, UPDATE = 1, END = 2, BUFFERS = [0xab0c0000, 0xab220000], SIDE = 320, LABELS = ['H-C3DSTART', 'S-C3DEXE'];
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, sim = lab.sim, c3d = s.camapp.c3d, queue = c3d.queue;
    const used = () => LABELS.filter((x) => pl.stand_ins_in_use().includes(x));
    ok(c3d.tid === 0 && !used().length, `before a request: task ${c3d.tid}, in use ${used()}`);
    // {the info pointers, the info {kind, the parameter's address}, the parameter}, as the play API builds them
    const send = (cmd, kind, param) => {
      const p = lab.nk.packet(new Uint8Array(32), 0x700);
      sim.write(p, pack('<IIIIII', p + 8, 0, kind, p + 16, param[0], param[1]));
      return lab.call(SYNC_SEND, { d0: queue, d1: cmd, a0: p }, null, null, 20000000).d0 >>> 0;
    };
    const state = () => ({ status: sim.u32(WORDS[MODEL].status), drawn: h(sim.u32(WORDS[MODEL].drawn)), pictures: c3d.pictures });
    const words = (b) => [sim.u32(b), sim.u32(b + 4 * SIDE * SIDE - 4), sim.u32(b + 4 * SIDE * SIDE)];
    const marked = () => { for (const b of BUFFERS) sim.write(b, new Uint8Array(4 * SIDE * SIDE + 4).fill(0x5A)); };
    const MARK = 0x5A5A5A5A, first = state();
    marked();
    const refused = [send(START, 5, BUFFERS), send(UPDATE, 5, [0, 0])];
    ok(same(refused, [0, 0]) && same(state(), first) && first.status === 0 && first.pictures === 0 && c3d.tid > 0 && words(BUFFERS[0])[0] === MARK, `kind 5: ${refused}, ${JSON.stringify(state())}, before ${JSON.stringify(first)}, task ${c3d.tid}`);
    ok(same(used(), ['H-C3DSTART']), `after it: in use ${used()}`);
    // the hue 0 at the GUI's 0 of vivid
    const started = send(START, 1, BUFFERS), on = state();
    ok(started === 0 && on.status === 2 && on.pictures === 0, `START of kind 1: ${started}, ${JSON.stringify(on)}`);
    const turns = (n) => Array.from({ length: n }, (_, k) => [send(UPDATE, 1, [(4 + (k & 1)) << 16, 0]), state().drawn]);
    const three = turns(3), [A, B] = BUFFERS.map(h);
    ok(same(three, [[0, A], [0, B], [0, A]]) && state().pictures === 3, `three UPDATEs: ${JSON.stringify(three)}`);
    ok(BUFFERS.every((b) => { const w = words(b); return w[0] === 0 && w[1] === 0 && w[2] === MARK; }), `the buffers' ends: ${BUFFERS.map((b) => words(b).map(h))}`);
    const other = [send(UPDATE, 0, [0, 0]), send(END, 0, [0, 0])];
    ok(same(other, [0, 0]) && state().status === 2 && state().pictures === 3, `UPDATE and END of kind 0 meanwhile: ${other}, ${JSON.stringify(state())}`);
    // a START while it is on, posted without a reply asked for: C3D sleeps and sends it to itself until the END
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const post = (cmd, kind, param) => {
      const p = lab.nk.packet(new Uint8Array(64), 0x600 + 0x40 * cmd);
      sim.write(p, pack('<IIIIIIIIIIII', p + 8, 16, 0, 0, cmd, p + 24, p + 32, 0, kind, p + 40, ...param));
      return lab.call(OLYQEWR, { d0: queue, d1: 0xFFFFFFFF, a0: p }, null, null, 200000).d0 | 0;
    };
    const first1 = () => h(sim.u32(WORDS[MODEL].buffers)), early = post(START, 1, [BUFFERS[1], BUFFERS[0]]);
    idle(350);
    ok(early === 0 && state().status === 2 && first1() === A, `a START while it is on: ${early}, ${JSON.stringify(state())}, the first buffer ${first1()}`);
    const ended = post(END, 1, [0, 0]);
    idle(350);
    ok(ended === 0 && state().status === 2 && first1() === B && same(turns(2), [[0, B], [0, A]]), `after the END: ${ended}, ${JSON.stringify(state())}, the first buffer ${first1()}`);
    const last = send(END, 1, [0, 0]);
    ok(last === 0 && state().status === 0, `END: ${last}, ${JSON.stringify(state())}`);
    send(START, 1, BUFFERS);
    ok(same(turns(2), [[0, A], [0, B]]), 'the next drawing begins with the first buffer');
    Object.defineProperty(c3d, 'turn', { get: () => 0, set: () => {} });
    const held = turns(2);
    ok(same(held, [[0, A], [0, A]]), `control, the turn held: ${JSON.stringify(held)}`);
    send(END, 1, [0, 0]);
    ok(same(used(), LABELS) && pl.stand_ins_in_use().includes('S-C3DREQ') === c3d.undrawn.length > 0, `at the end: in use ${used()}, not drawn ${c3d.undrawn}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 900)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.slice(2), runs = [['--draw', 'C3D\'s pictures', c3dDrawUnits], ['--rules', 'the C3D module\'s rules', c3dRuleUnits], ['--session', 'C3D\'s requests', c3dSession]];
  let bad = 0;
  for (const [flag, what, run] of runs) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}${r.skipped?.length ? `, not unpacked: ${r.skipped}` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
