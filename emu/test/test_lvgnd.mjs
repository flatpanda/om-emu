// The plane the GUI has the graphics processor draw into, in the kind-1 compositor (IMG2 in format 3 at PLANC 0x1100,
// A-IMGARGB-1, src/dev/vsccompose.mjs), and the drawing itself (src/lab/c3dtask.mjs, src/lab/c3ddraw.mjs): Live GND on
// E146 and E147 (docs/hle-gaps/4.2.md 4.2.14, 4.2.19)
//   lvgndUnits     channel 2 programmed as the TFT's open leaves it, IMG1 with IMG2 over a part of it, IMG2's pixels of
//                  every alpha class and colour: word for word refs/display.mjs's reference, and at the EVF's
//                  scaling while all of it is transparent. Controls: the bytes in the three other
//                  orders give another picture; without the opt-in PLANC_UNOBSERVED, as before; IMG1 with the word,
//                  format 0, another level, a pixel position and a short burst are refused; scaled, one pixel of
//                  alpha 1 is refused
//   lvgndScaled    the same plane through the scaler (A-IMGARGB-2, docs/hle-gaps/4.2.md 4.2.28): random pixels by two
//                  different steps, 800 x 600 onto 640 x 480 and onto 1024 x 768, word for word the reference's; a figure
//                  of one colour stays that colour inside; half-way between opaque white and a cleared pixel, over
//                  black, a quarter of white; the last column and row repeat, with nothing read past them. Controls:
//                  colours weighed by alpha give a half there; one step for both axes gives another picture; a burst
//                  that ends before the last column is refused
//   lvgndSession   (the process's model, E146 or E147) a play session over the moving scene, the function key assigned
//                  to Live GND: with it on the player keeps publishing new frames, a dial changes the GND's mark at
//                  the top left and nothing refuses, S-C3DDRAW and A-IMGARGB-1 are in the session's list and not before; the
//                  plane shows START's two buffers in turn, and its line goes through the middle, turned as asked;
//                  the key again takes the plane off (the GND stays set); S2 with the screen open takes
//                  one picture (4.3.106). Control: without the opt-in the composite is refused and the published frame
//                  stays. The same key and dial on the EVF, whose plane is scaled (A-IMGARGB-2, listed too): its line on
//                  the screen, IMG2 alone, goes through the middle at the angle asked for. Control: without that
//                  assumption the composite is refused, RSZ_UNMODELLED
//   lvgndAfterShot (the same) Live GND after a still, whose pipe used the plane's memory: the plane is transparent but
//                  for the line and its marker and every frame is published, on the TFT and the EVF. Control: the mutant
//                  c3d-uncleared leaves the picture's bytes in it: other pixels
//   node emu/test/test_lvgnd.mjs [--units] [--scaled] [--session] [--evf] [--shot]       (OM_EMU_MODEL=E146, E147 for the sessions)
import { reference, PLANES } from '../refs/display.mjs';
import { vscTables } from '../src/dev/vscregs.mjs';

const h = (x) => '0x' + (x >>> 0).toString(16), A_ARGB = 2, A_SCALE = 0x400, ARGB = 0x1100;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

// channel 2 of a bare machine as the TFT's open leaves it, IMG1 over all of a W x H window and IMG2 over a part of it:
// {fresh(change): the composite and the reference's, at: a register's offset by name, drawing: IMG2's pixels, V, W, H ..}
async function bench() {
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const rom = (await import('../checks/lib/env.mjs')).loadImage();
  const names = vscTables(rom).chan, at = new Map(names.map(([off, n]) => [n, off]));
  const C = 2, W = 64, H = 32, BG = 0x00808010, IMG1 = 0xA0100000, IMG2 = 0xA0200000, PW = 40, PH = 20, STRIDE = 256;
  // IMG2's pixels [alpha, blue, green, red]: the ends of alpha, their neighbours, the middle, and a pseudo-random rest
  const ALPHAS = [0, 1, 2, 64, 127, 128, 200, 254, 255];
  let seed = 1;
  const rnd = () => { seed = Math.imul(seed, 1103515245) + 12345 >>> 0; return seed >>> 16 & 0xFF; };
  const drawing = new Uint8Array(STRIDE * PH);
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) drawing.set([(i + j) % 3 ? ALPHAS[(i + 5 * j) % 9] : rnd(), rnd(), rnd(), rnd()], STRIDE * j + 4 * i);
  const under = new Uint8Array(128 * H).map(rnd);
  const fresh = ({ regs = {}, assume = A_ARGB, pixels = drawing, size = W * H } = {}) => {
    const v = createMachine({ rom }).devices.vsc, bank = new Map(names.map(([, n]) => [n, null]));
    v.dset(V.chanDbg(C, V.CH.LINE_NS), 1000);
    const reg = (n, x) => { if (!at.has(n)) throw new Error(`no register ${n}`); v.write(C * V.CHAN_STRIDE + at.get(n), x, 4, false); bank.set(n, x >>> 0); };
    // the TFT open's A13 values (vsccompose.mjs FEATURES), the window, IMG1 over all of it and IMG2 over a part
    const all = { CTRL2: 0x1C0, CTRL3: 1, SRAM1: 0x4000, SRAM3: 0x4000, VIDEOAREA3: 8, IMG1HDLY: 0x2E, IMG2HDLY: 0x2E, IMG3HDLY: 0x2E, OSD1HDLY: 0x2E,
      OSD2HDLY: 0x30, OSD3HDLY: 0x32, MIXHDLY: 0x2E, IMG1LPF: 0x100, LPF3: 0x100, LPF4: 0x100, LPF5: 0x100, LPF6: 0x100,
      SYNC1: 1 << 24, SYNC2: 100, VIDEOAREA1: 40 << 16 | W, VIDEOAREA2: 4 << 16 | H, BG, MIXODR2: 8, OSDMIX: 0x111111, IMGDMASPOS: 0,
      OSDFMT1: 0x111, OSDFMT2: 0x11, OSDRESO: 0, OSDCP2: 0, DMAEN: 0x30,
      IMG1AREA1: 40 << 16 | W, IMG1AREA2: 4 << 16 | H, IMG1DMASADR: IMG1 >>> 4, IMG1DMALD: 8, IMG1DMABN: 8, IMG1FMT: 0, IMG1PLANC: 0x100, IMG1RSZ1: 0,
      IMG2AREA1: (40 + 6) << 16 | PW, IMG2AREA2: (4 + 3) << 16 | PH, IMG2DMASADR: IMG2 >>> 4, IMG2DMALD: STRIDE / 128 << 3, IMG2DMABN: 2 << 3, IMG2FMT: 3,
      IMG2PLANC: ARGB, IMG2RSZ1: 0, IMG2BC: 0x10F, ...regs };
    for (const [n, x] of Object.entries(all)) reg(n, x);
    v.bus.write(IMG1, under); v.bus.write(IMG2, pixels);
    v.dbg[V.chanDbg(C, V.CH.ASSUME)] = assume & 0xFF; v.dbg[V.chanDbg(C, V.CH.ASSUME2)] = assume >>> 8;
    const bell = (cmd) => { v.doorbell(0, cmd | C << 8, 4, false); return v.dget(V.D.LAST_RESULT); };
    bell(4); bell(2);
    const status = bell(3), hd = (i) => v.dget(V.D.HDR + 4 * i), errs = [];
    for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12) & 0xFFF]);
    const ref = reference(C, bank, new Uint32Array(1536), new Uint8Array(1536), (a, n) => { const b = new Uint8Array(n); v.bus.read(a, b, 0, n); return b; }, PLANES, null, [...(assume & A_ARGB ? ['A-IMGARGB-1'] : []), ...(assume & A_SCALE ? ['A-IMGARGB-2'] : [])]);
    return { status, errs, words: Array.from(v.out.subarray(0, size)), assumed: hd(14), counted: v.argbAssumed(), scaled: v.argbScaled(), ref: Array.from(ref[2]), drawn: ref[3], skipped: [...ref[4].keys()] };
  };
  return { V, at, fresh, drawing, rnd, W, H, PW, PH, STRIDE, IMG2 };
}

export async function lvgndUnits() {
  const t = tester('the drawn plane'), { ok } = t, { V, at, fresh, drawing, W, PW, PH, STRIDE, IMG2 } = await bench();
  const base = fresh({ regs: { DMAEN: 0x20 } });
  ok(base.status === 0 && !base.errs.length && same(base.words, base.ref) && base.assumed === 0 && base.counted === 0, `IMG1 alone: ${base.status}, ${JSON.stringify(base.errs)}, the reference ${same(base.words, base.ref)}, ASSUMED ${h(base.assumed)}`);
  const c = fresh(), differ = c.words.filter((x, k) => x !== base.words[k]).length;
  ok(c.status === 0 && !c.errs.length && same(c.words, c.ref) && same(c.drawn, ['IMG1', 'IMG2']) && c.assumed === A_ARGB && c.counted === 1 && differ > PW * PH / 2,
    `over IMG1: ${c.status}, ${JSON.stringify(c.errs)}, ${c.words.filter((x, k) => x !== c.ref[k]).length} pixels off the reference, ${differ} changed, ASSUMED ${h(c.assumed)}, counted ${c.counted}`);
  // an opaque and a transparent pixel by hand
  const one = (px) => { const p = new Uint8Array(STRIDE * PH); p.set(px); return fresh({ pixels: p }).words[3 * W + 6]; };
  ok(one([255, 0, 0, 255]) === 0x00FF544C && one([255, 255, 0, 0]) === 0x006BFF1D && one([0, 255, 255, 255]) === base.words[3 * W + 6], `red ${h(one([255, 0, 0, 255]))}, blue ${h(one([255, 255, 0, 0]))}, transparent ${h(one([0, 255, 255, 255]))}`);
  // controls: other byte orders are other pictures
  for (const [what, o] of [['R, G, B, alpha', [3, 2, 1, 0]], ['alpha, R, G, B', [0, 3, 2, 1]], ['B, G, R, alpha', [1, 2, 3, 0]]]) {
    const p = drawing.map((_, k) => drawing[(k & ~3) + o[k & 3]]);
    ok(!same(fresh({ pixels: p }).words, c.ref), `control: the bytes as ${what} give the same picture`);
  }
  // what stays refused, with IMG2's pixels not drawn
  const refused = (what, code, offName, over, plane = 'IMG2') => {
    const r = fresh(over);
    ok(r.errs.length === 1 && r.errs[0][0] === V.E[code] && r.errs[0][1] === at.get(offName) && r.counted === 0 && r.skipped.includes(plane) && (plane !== 'IMG2' || same(r.words, base.words)),
      `${what}: ${code} at ${offName}: ${JSON.stringify(r.errs)}, counted ${r.counted}, the reference skips ${r.skipped}`);
  };
  refused('without the opt-in', 'PLANC_UNOBSERVED', 'IMG2PLANC', { assume: 0 });
  refused('the bit at another level', 'PLANC_UNOBSERVED', 'IMG2PLANC', { regs: { IMG2PLANC: 0x1074 } });
  refused('format 3 without the alpha bit', 'FMT_UNMODELLED', 'IMG2FMT', { regs: { IMG2PLANC: 0x100 } });
  refused('format 0 with it', 'FMT_UNMODELLED', 'IMG2FMT', { regs: { IMG2FMT: 0 } });
  refused('IMG1 with the word', 'PLANC_UNOBSERVED', 'IMG1PLANC', { regs: { DMAEN: 0x20, IMG1PLANC: ARGB, IMG1FMT: 3 } }, 'IMG1');
  refused('a start inside a burst', 'SPOS_UNMODELLED', 'IMGDMASPOS', { regs: { IMG2DMASADR: IMG2 + 16 >>> 4, IMGDMASPOS: 8 << 8 } });
  refused('a burst shorter than the row', 'DMABN_SHORT', 'IMG2DMABN', { regs: { IMG2DMABN: 1 << 3 } });
  // the EVF's form: the plane scaled, 0xc80 (800 onto 1024), accepted while transparent, colours or not
  const SCALED = { IMG2RSZ1: 0x11, IMG2RSZ2: 0xC80, IMG2RSZ4: 0xC80 }, clear = drawing.map((x, k) => (k & 3 ? x : 0)), dot = clear.slice();
  const s = fresh({ regs: SCALED, pixels: clear });
  ok(s.status === 0 && !s.errs.length && same(s.words, base.words) && same(s.words, s.ref) && s.assumed === A_ARGB && s.counted === 1, `scaled and transparent: ${s.status}, ${JSON.stringify(s.errs)}, IMG1 alone ${same(s.words, base.words)}`);
  dot[STRIDE * 10 + 4 * 20] = 1;
  refused('scaled with one pixel of alpha 1', 'RSZ_UNMODELLED', 'IMG2RSZ1', { regs: SCALED, pixels: dot });
  return { checks: t.checks, bad: t.bad };
}

export async function lvgndScaled() {
  const t = tester('the drawn plane scaled'), { ok } = t, { V, at, fresh, rnd, W, PH, STRIDE } = await bench();
  const A2 = A_ARGB | A_SCALE, HALF = { IMG2RSZ1: 0x11, IMG2RSZ2: 0x800, IMG2RSZ4: 0x800 };
  const off = (r) => r.words.filter((x, k) => x !== r.ref[k]).length, said = (r) => `${r.status}, ${JSON.stringify(r.errs)}, ${off(r)} pixels off the reference, ASSUMED ${h(r.assumed)}, scaled ${r.scaled}`;
  // a figure of one colour on a cleared plane, over black: columns 4..7 of rows 2..5 opaque white
  const figure = new Uint8Array(STRIDE * PH);
  for (let j = 2; j < 6; j++) for (let i = 4; i < 8; i++) figure.fill(255, STRIDE * j + 4 * i, STRIDE * j + 4 * i + 4);
  const f = fresh({ regs: { ...HALF, DMAEN: 0x10, BG: 0x808000 }, pixels: figure, assume: A2 }), pix = (i, j) => f.words[(3 + j) * W + 6 + i] & 0xFF;
  ok(f.status === 0 && !f.errs.length && off(f) === 0 && same(f.drawn, ['IMG2']) && f.assumed === A2 && f.scaled === 1, `a white figure at twice its size: ${said(f)}`);
  ok([8, 9, 13, 14].every((i) => pix(i, 6) === 255) && pix(6, 6) === 0 && pix(16, 6) === 0 && pix(8, 2) === 0, `inside ${[8, 9, 13, 14].map((i) => pix(i, 6))}, outside ${pix(6, 6)}, ${pix(16, 6)}, ${pix(8, 2)}`);
  // half-way: alpha and colour 128, so 128 x 128 / 255; weighed by alpha the colour would be 255 there
  const by = (colour) => Math.round(colour * 128 / 255);
  ok([[7, 6], [15, 6], [8, 3], [8, 11]].every(([i, j]) => pix(i, j) === by(128)) && by(128) === 64 && by(255) === 128, `half-way to a cleared pixel: ${[[7, 6], [15, 6], [8, 3], [8, 11]].map(([i, j]) => pix(i, j))}, want 64, weighed by alpha 128`);
  // transparent throughout: as without the opt-in, and not counted as shown
  const clear = fresh({ regs: HALF, pixels: new Uint8Array(STRIDE * PH), assume: A2 });
  ok(clear.status === 0 && !clear.errs.length && off(clear) === 0 && clear.scaled === 0 && clear.counted === 1 && clear.assumed === A_ARGB, `transparent: ${said(clear)}`);
  // the sizes of the EVFs' planes, 800 x 600 at 3200 bytes a row, with a row past the last: random pixels, a blue
  // first and a red last column, white below. A tap past column 799 would be the next row's blue, one past row 599 white
  const SW = 800, SH = 600, big = new Uint8Array(4 * SW * (SH + 1)).map(rnd);
  for (let j = 0; j < SH; j++) { big.set([255, 255, 0, 0], 4 * SW * j); big.set([255, 0, 0, 255], 4 * SW * (j + 1) - 4); }
  for (let i = 0; i < SW; i++) big.set([255, 0, 255, 0], 4 * (SW * (SH - 1) + i));
  big.fill(255, 4 * SW * SH);
  const onto = (w, hh, sh, sv, over = {}) => fresh({ size: w * hh, pixels: big, assume: A2, regs: { DMAEN: 0x10, VIDEOAREA1: 40 << 16 | w, VIDEOAREA2: 4 << 16 | hh, SYNC2: 1000,
    IMG2AREA1: 40 << 16 | w, IMG2AREA2: 4 << 16 | hh, IMG2DMALD: 25 << 3, IMG2DMABN: 25 << 3, IMG2RSZ1: 0x11, IMG2RSZ2: sh, IMG2RSZ4: sv, ...over } });
  const RED = 0x00FF544C, GREEN = 0x00152B95;
  const up = onto(1024, 768, 0xC80, 0xC80), last = [up.words[1024 * 400 + 1023], up.words[1024 * 767 + 500]];
  ok(up.status === 0 && !up.errs.length && off(up) === 0 && up.scaled === 1 && last[0] === RED && last[1] === GREEN, `800 x 600 onto 1024 x 768: ${said(up)}, the last column ${h(last[0])}, the last row ${h(last[1])}`);
  // the setters' own steps for a reduction, 0x1401 across and 0x13f8 down; control: one step for both
  const down = onto(640, 480, 0x1401, 0x13F8), one = onto(640, 480, 0x1401, 0x1401);
  ok(down.status === 0 && !down.errs.length && off(down) === 0, `800 x 600 onto 640 x 480: ${said(down)}`);
  ok(off({ words: one.words, ref: down.ref }) > 1000, 'control: the step across taken for the one down gives the same picture');
  const short = onto(1024, 768, 0xC80, 0xC80, { IMG2DMABN: 24 << 3 });
  ok(short.errs.length === 1 && short.errs[0][0] === V.E.DMABN_SHORT && short.errs[0][1] === at.get('IMG2DMABN') && short.scaled === 0, `a burst short of the last column: ${JSON.stringify(short.errs)}`);
  return { checks: t.checks, bad: t.bad };
}

// the function key Live GND is assigned to: the key's setting (E146's MODE_CUSTOM_SW_6, E147's MODE_CUSTOM_SW_3), the
// body's value MODE_DIGITAL_GND, and the button
const KEYS = { E146: [571, 2138, 'front1'], E147: [49, 2166, 'ael'] };

export async function lvgndSession(device = 'tft') {
  const { MODEL } = await import('../src/fw/model.mjs');
  const evf = device === 'evf', t = tester(`${MODEL} Live GND, ${device}`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device }, env);
  const CH = evf ? 1 : 2, at = (n) => vscTables(env.rom).chan.find(([, x]) => x === n)[0] / 4, LABELS = ['S-C3DDRAW', 'A-IMGARGB-1', ...(evf ? ['A-IMGARGB-2'] : [])];
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, [id, value, button] = KEYS[MODEL];
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const send = (input) => { pl.run_input(input); if (pl.error) throw pl.error; };
    const key = (k, hold = 150, rest = 1000) => { s.key(k, 'down'); s.camapp.pump(); idle(hold); s.key(k, 'up'); s.camapp.pump(); idle(rest); };
    // the published frames while the scene moves: how many of n are new, and the last refusal
    const publish = (n = 3) => {
      let fresh = 0, error = null;
      for (let k = 0; k < n; k++) { const seq = pl.frame_seq; idle(300); pl.publish_frame(); fresh += pl.frame_seq > seq ? 1 : 0; error = pl.frame_error?.slice(0, 200) ?? error; }
      return { fresh, error };
    };
    // the OSD planes alone at the screen's top left, where the GND's mark and name are
    const mark = () => { lab.vsc.set_view(CH, 0x38); try { const c = lab.compose(device, false, false), { width, height } = c.header; return Array.from({ length: Math.floor(height / 5) }, (_, y) => Array.from(c.words.slice(y * width, y * width + (width >> 2)))).flat(); } finally { lab.vsc.set_view(CH, 0x3F); } };
    const used = () => LABELS.filter((x) => pl.stand_ins_in_use().includes(x));
    // the last picture: its buffer, whether IMG2 reads it, the angle asked for and the line's fall from column 100 to 700
    const c3d = s.camapp.c3d, W = 800, H = 600;
    const picture = () => {
      const { param, buffer } = c3d.last, p = lab.sim.read(param, 6), px = lab.sim.read(buffer, 4 * W * H);
      const row = (x) => { let sum = 0, n = 0; for (let y = 0; y < H; y++) { const a = px[4 * (W * y + x)]; sum += a * (y + 0.5); n += a; } return n ? sum / n : null; };
      return { buffer, shown: lab.sim.m.devices.vsc.ch[CH].m[at('IMG2DMASADR')] * 16 >>> 0 === buffer, angle: p[2] | p[3] << 8, middle: (row(100) + row(700)) / 2, fall: row(700) - row(100) };
    };
    // the point (400, 300) from below, so its row from above; a pixel of coverage's rounding
    const right = (p) => p.shown && Math.abs(p.middle - 300) < 1 && Math.abs(p.fall - 600 * Math.tan(p.angle * Math.PI / 180)) < 1.5;
    idle(500);
    send({ type: 'scene', change: { preset: 'moving', liveview: true } });
    key('s1');
    send({ type: 'token', token: `SET:${id}=${value}` });
    const off = publish(), offMark = mark();
    ok(off.fresh === 3 && !off.error && !used().length, `before: ${JSON.stringify(off)}, in use ${used()}`);
    key(button);
    const on = publish(), onMark = mark();
    ok(on.fresh === 3 && !on.error && !same(onMark, offMark), `on: ${JSON.stringify(on)}, the mark ${same(onMark, offMark) ? 'missing' : 'shows'}`);
    // (E146's GUI sends the same UPDATE again about every 200 ms on the EVF, X)
    ok(same(used(), LABELS) && !c3d.undrawn.length && !pl.stand_ins_in_use().includes('S-C3DREQ') && (evf ? c3d.pictures > 0 : c3d.pictures === 1), `on: in use ${used()}, not drawn ${c3d.undrawn}, ${c3d.pictures} pictures`);
    if (!evf) {
      const seen = [picture()];
      for (const [id, k] of [['main', 3], ['sub', 2]]) for (let i = 0; i < k; i++) { send({ type: 'dial', id, detents: 1 }); idle(100); seen.push(picture()); }
      ok(seen.every((p, i) => right(p) && (i === 0 || (p.buffer !== seen[i - 1].buffer && p.angle !== seen[i - 1].angle))) && new Set(seen.map((p) => p.buffer)).size === 2, `the line at each step: ${JSON.stringify(seen)}`);
      // the control: another angle's line, and the buffer not shown
      ok(!right({ ...seen[4], angle: seen[5].angle }) && !right({ ...seen[4], shown: false }), `control: ${JSON.stringify(seen[4])} as another angle`);
    }
    if (evf) {
      // IMG2 alone on the screen, over the background: the line's row in the plane's window (E146's is not the screen's
      // middle) at an eighth and seven eighths of its width
      const line = () => {
        lab.vsc.set_view(CH, 2);
        try {
          const c = lab.compose(device, false, false), { width } = c.header, { x0, y0, w, h: hh } = c.planes.IMG2, back = c.words[0] & 0xFF, p = lab.sim.read(c3d.last.param, 6), xs = [w >> 3, w - 1 - (w >> 3)];
          const [l, r] = xs.map((x) => { let sum = 0, n = 0; for (let y = 0; y < hh; y++) { const v = Math.abs((c.words[(y0 + y) * width + x0 + x] & 0xFF) - back); sum += v * (y + 0.5); n += v; } return n ? sum / n : NaN; });
          return { angle: p[2] | p[3] << 8, middle: (l + r) / 2 - hh / 2, fall: (r - l) * 600 / hh, across: (xs[1] - xs[0]) * 800 / w, errors: c.errors.length };
        } finally { lab.vsc.set_view(CH, 0x3F); }
      };
      const good = (p) => !p.errors && Math.abs(p.middle) < 1.5 && Math.abs(p.fall - p.across * Math.tan(p.angle * Math.PI / 180)) < 2.5, seen = [line()];
      for (let i = 0; i < 3; i++) { send({ type: 'dial', id: 'main', detents: 1 }); idle(400); seen.push(line()); }
      ok(seen.every(good) && new Set(seen.map((p) => p.angle)).size === 4, `the line on the screen: ${JSON.stringify(seen)}`);
      ok(!good({ ...seen[3], angle: seen[2].angle }), 'control: the line as another angle');
      lab.assume('A-IMGARGB-2', false, [CH]);
      const refused = publish();
      ok(refused.fresh === 0 && /RSZ_UNMODELLED/.test(refused.error ?? ''), `control, without A-IMGARGB-2: ${JSON.stringify(refused)}`);
      lab.assume('A-IMGARGB-2', true, [CH]);
    }
    send({ type: 'dial', id: 'main', detents: 3 });
    const turned = publish(), turnedMark = mark();
    send({ type: 'dial', id: 'sub', detents: 2 });
    const again = publish(), againMark = mark();
    ok(turned.fresh === 3 && again.fresh === 3 && !turned.error && !again.error && !(same(turnedMark, onMark) && same(againMark, turnedMark)), `the dials: ${JSON.stringify([turned, again])}, the mark ${same(turnedMark, onMark) ? 'the same' : 'another'} and ${same(againMark, turnedMark) ? 'the same' : 'another'}`);
    // the control: as before the opt-in
    lab.assume('A-IMGARGB-1', false, [CH]);
    const frozen = publish();
    ok(frozen.fresh === 0 && /PLANC_UNOBSERVED/.test(frozen.error ?? ''), `control, without A-IMGARGB-1: ${JSON.stringify(frozen)}`);
    lab.assume('A-IMGARGB-1', true, [CH]);
    key(button);
    const ended = publish(), dmaen = lab.sim.m.devices.vsc.ch[CH].m[at('DMAEN')];
    ok(ended.fresh === 3 && !ended.error && !(dmaen & 0x10) && !same(mark(), againMark), `the key again: ${JSON.stringify(ended)}, DMAEN ${h(dmaen)} (IMG2 is 0x10)`);
    if (!evf) {
      key(button);
      let stop = null;
      const files = s.camapp.images.length;
      try { s.key('s1', 'down'); s.camapp.pump(); idle(600); key('s2', 700, 100); idle(3000); } catch (e) { stop = e.message; }
      ok(stop === null && s.camapp.images.length === files + 1 && s.cpu1.dsp.gnd_jobs.length === 1, `S2 with it on takes one picture (test_livegnd.mjs has what is in it): ${stop?.slice(0, 300) ?? ''} ${s.camapp.images.length - files}`);
    }
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 600)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

export async function lvgndAfterShot() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} Live GND after a still`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const at = (n) => vscTables(loadImage()).chan.find(([, x]) => x === n)[0] / 4, [id, value, button] = KEYS[MODEL];
  for (const [device, mutant] of [['tft'], ['evf'], ['tft', 'c3d-uncleared'], ['evf', 'c3d-uncleared']]) {
    const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device, x_mutant: mutant }, env);
    const name = `${device}${mutant ? `, the mutant ${mutant}` : ''}`;
    try {
      pl.open_session();
      const s = pl.session, lab = s.lab, m = lab.sim.m.devices.vsc.ch[device === 'evf' ? 1 : 2].m;
      const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
      const input = (type, k, action, ms) => { pl.run_input({ type, id: k, action }); if (pl.error) throw pl.error; idle(ms); };
      const key = (k) => { input('key', k, 'down', 150); input('key', k, 'up', 1000); };
      idle(500);
      pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true } });
      key('s1');
      for (const [k, action, ms] of [['s1', 'down', 500], ['s2', 'down', 500], ['s2', 'up', 0], ['s1', 'up', 2500]]) input('key', k, action, ms);
      pl.run_input({ type: 'token', token: `SET:${id}=${value}` });
      key(button);
      const seq = pl.frame_seq;
      idle(300);
      pl.publish_frame();
      const base = (m[at('IMG2DMASADR')] << 4) >>> 0, stride = (m[at('IMG2DMALD')] >>> 3) * 128, plane = lab.sim.read(base, stride * 600);
      // the plane's bytes outside the drawing, whose line goes through (400, 300) turned as asked and whose marker is there
      const a = (([l, h]) => l | h << 8)(lab.sim.read(s.camapp.c3d.last.param + 2, 2)) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
      const drawing = (x, y) => (Math.abs((y + 0.5 - 300) * cos - (x + 0.5 - 400) * sin) < 2 || (Math.abs(x - 400) < 24 && Math.abs(y - 300) < 24));
      const got = { files: s.camapp.images.length, on: (m[at('DMAEN')] & 0x10) !== 0, drawn: s.camapp.c3d.drawn, bytes: plane.reduce((n, x, i) => n + (x && !drawing((i % stride) >> 2, Math.floor(i / stride)) ? 1 : 0), 0), fresh: pl.frame_seq > seq, error: pl.frame_error?.slice(0, 160) ?? null };
      ok(got.files === 1 && got.on && got.drawn > 0 && got.fresh && !got.error && (mutant ? got.bytes > 0 : got.bytes === 0), `${name}: ${JSON.stringify(got)}`);
    } catch (e) { t.bad.push(`${MODEL} ${name}: ${e.stack.slice(0, 600)}`); }
    finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--scaled', '--session', '--evf', '--shot']);
  const only = process.argv.slice(2), runs = [['--units', 'the plane the GPU draws', lvgndUnits], ['--scaled', 'that plane scaled', lvgndScaled], ['--session', 'Live GND in play', lvgndSession],
    ['--evf', 'Live GND on the EVF', () => lvgndSession('evf')], ['--shot', 'Live GND after a still', lvgndAfterShot]];
  let bad = 0;
  for (const [flag, what, run] of runs) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
