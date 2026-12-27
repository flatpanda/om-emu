// The plane the GUI has the graphics processor draw into, in the kind-1 compositor (IMG2 in format 3 at PLANC 0x1100,
// A-IMGARGB-1, src/dev/vsccompose.mjs), and the drawing itself (src/lab/c3dtask.mjs, src/lab/c3ddraw.mjs): Live GND on
// E146 and E147 (docs/hle-gaps/4.2.md 4.2.14, 4.2.19)
//   lvgndUnits     channel 2 programmed as the TFT's open leaves it, IMG1 with IMG2 over a part of it, IMG2's pixels of
//                  every alpha class and colour: word for word refs/display.mjs's reference, and at the EVF's
//                  scaling while all of it is transparent. Controls: the bytes in the three other
//                  orders give another picture; without the opt-in PLANC_UNOBSERVED, as before; IMG1 with the word,
//                  format 0, another level, a pixel position and a short burst are refused; scaled, one pixel of
//                  alpha 1 is refused
//   lvgndSession   (the process's model, E146 or E147) a play session over the moving scene, the function key assigned
//                  to Live GND: with it on the player keeps publishing new frames, a dial changes the GND's mark at
//                  the top left and nothing refuses, S-C3DDRAW and A-IMGARGB-1 are in the session's list and not before; the
//                  plane shows START's two buffers in turn, and its line goes through the middle, turned as asked;
//                  the key again takes the plane off (the GND stays set); S2 with the screen open takes
//                  one picture (4.3.106). Control: without the opt-in the composite is refused and the published frame
//                  stays. The same key and dial on the EVF, whose plane is scaled and
//                  stays empty, S-C3DREQ
//   lvgndAfterShot (the same) Live GND after a still, whose pipe used the plane's memory: the plane is transparent but
//                  for the line and its marker (on the EVF throughout) and every frame is published, on the TFT and the
//                  EVF. Control: the mutant c3d-uncleared leaves the picture's bytes in it: other pixels on the TFT, the
//                  composite refused on the EVF
//   node emu/test/test_lvgnd.mjs [--units] [--session] [--evf] [--shot]       (OM_EMU_MODEL=E146, E147 for the sessions)
import { reference, PLANES } from '../refs/display.mjs';
import { vscTables } from '../src/dev/vscregs.mjs';

const h = (x) => '0x' + (x >>> 0).toString(16), A_ARGB = 2, ARGB = 0x1100;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

export async function lvgndUnits() {
  const t = tester('the drawn plane'), { ok } = t;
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
  const fresh = ({ regs = {}, assume = A_ARGB, pixels = drawing } = {}) => {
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
    v.dbg[V.chanDbg(C, V.CH.ASSUME)] = assume;
    const bell = (cmd) => { v.doorbell(0, cmd | C << 8, 4, false); return v.dget(V.D.LAST_RESULT); };
    bell(4); bell(2);
    const status = bell(3), hd = (i) => v.dget(V.D.HDR + 4 * i), errs = [];
    for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12) & 0xFFF]);
    const ref = reference(C, bank, new Uint32Array(1536), new Uint8Array(1536), (a, n) => { const b = new Uint8Array(n); v.bus.read(a, b, 0, n); return b; }, PLANES, null, assume & A_ARGB ? ['A-IMGARGB-1'] : []);
    return { status, errs, words: Array.from(v.out.subarray(0, W * H)), assumed: hd(14), counted: v.argbAssumed(), ref: Array.from(ref[2]), drawn: ref[3], skipped: [...ref[4].keys()] };
  };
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
  const CH = evf ? 1 : 2, at = (n) => vscTables(env.rom).chan.find(([, x]) => x === n)[0] / 4, LABELS = [evf ? 'S-C3DREQ' : 'S-C3DDRAW', 'A-IMGARGB-1'];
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
    ok(same(used(), LABELS) && c3d.undrawn.join() === (evf ? 'LIVE_GND' : '') && (evf ? c3d.pictures > 0 : c3d.pictures === 1), `on: in use ${used()}, not drawn ${c3d.undrawn}, ${c3d.pictures} pictures`);
    if (!evf) {
      const seen = [picture()];
      for (const [id, k] of [['main', 3], ['sub', 2]]) for (let i = 0; i < k; i++) { send({ type: 'dial', id, detents: 1 }); idle(100); seen.push(picture()); }
      ok(seen.every((p, i) => right(p) && (i === 0 || (p.buffer !== seen[i - 1].buffer && p.angle !== seen[i - 1].angle))) && new Set(seen.map((p) => p.buffer)).size === 2, `the line at each step: ${JSON.stringify(seen)}`);
      // the control: another angle's line, and the buffer not shown
      ok(!right({ ...seen[4], angle: seen[5].angle }) && !right({ ...seen[4], shown: false }), `control: ${JSON.stringify(seen[4])} as another angle`);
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
      const drawing = (x, y) => device === 'tft' && (Math.abs((y + 0.5 - 300) * cos - (x + 0.5 - 400) * sin) < 2 || (Math.abs(x - 400) < 24 && Math.abs(y - 300) < 24));
      const got = { files: s.camapp.images.length, on: (m[at('DMAEN')] & 0x10) !== 0, drawn: s.camapp.c3d.drawn, bytes: plane.reduce((n, x, i) => n + (x && !drawing((i % stride) >> 2, Math.floor(i / stride)) ? 1 : 0), 0), fresh: pl.frame_seq > seq, error: pl.frame_error?.slice(0, 160) ?? null };
      ok(got.files === 1 && got.on && got.drawn > 0 === (device === 'tft') && (mutant ? got.bytes > 0 && got.fresh === (device === 'tft') : got.bytes === 0 && got.fresh && !got.error), `${name}: ${JSON.stringify(got)}`);
    } catch (e) { t.bad.push(`${MODEL} ${name}: ${e.stack.slice(0, 600)}`); }
    finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = process.argv.slice(2), runs = [['--units', 'the plane the GPU draws', lvgndUnits], ['--session', 'Live GND in play', lvgndSession],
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
