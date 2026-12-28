// Peaking on the kind-2 VSC (docs/hle-gaps/4.2.md 4.2.22; src/dev/vsccompose2.mjs peakForm2, A-PEAK-2) and the key's
// stand-in where the shooting component does not run (src/lab/lvpeaking.mjs, S-LVPEAKING). The kind-1 unit and the
// OM-1's key are test_peaking.mjs, whose outline by hand and settings' values are used here:
//   peaking2Units    firmware-free, on E144's board in a child: channel 0's latched bank as the TFT's open leaves it with
//                    IMG1 and the unit's registers in their writers' forms, against the composite without them. On: both
//                    signs of the filter in their colours, the thresholds' edge, the offset both ways, an OSD plane's
//                    pixel over a marked one, the picture at its place though its area starts two lines earlier. Off
//                    (PEAK1 0 or never written): the same words as without the unit. Controls: without the opt-in and
//                    with each register outside its writers' form or never written the composite is FEATURE_UNOBSERVED
//                    at that register
//   peaking2Rule     (the main blocks) facts-system.mjs livePeaking on every body in unpacked/: the two requests' ids and
//                    the functions; a changed wrapper is refused
//   peaking2Session  (the process's model, E144 by default; the TFT, or the EVF with --evf) a button set to Peaking,
//                    pressed in the live view: the registers for each colour and level and with 'Image Brightness Adj.',
//                    IMG1 with its outline pixel by pixel, the whole frame with it under the GUI (test_peaking.mjs
//                    underGui), and the picture of before after the second press. Controls:
//                    without A-PEAK-2 the frame is refused, and with the mutant no-lvpeaking the key changes nothing
//   node emu/test/test_peaking2.mjs [--units] [--rule] [--session] [--evf] [--control]     (OM_EMU_MODEL=E130, E139 ..)
import { spawnSync } from 'node:child_process';
import { COLOURS, CURVE, FILTER, outline, underGui } from './test_peaking.mjs';

const SELF = new URL(import.meta.url).pathname;
// PEAK1-14 and AREA25-27 of the firmware's own table of register names
const PEAK = [null, 0x32C, 0x338, 0x33C, 0x340, 0x344, 0x3C8, 0x3CC, 0x3D0, 0x3D4, 0x3D8, 0x3DC, 0x3E0, 0x3E4, 0x3E8], AREA25 = 0x314, AREA26 = 0x318, AREA27 = 0x31C;
const IMG1 = { x: 0x0A4, y: 0x0A8, h: 0x0AC }, VIEW = { x: 0x0F8, y: 0x0FC, h: 0x100 };
const ALL = [AREA25, AREA26, AREA27, ...PEAK.slice(1)], A_PEAK = 0x800;
// the colours in 8 bits, Cr Cb Y: kind 1's words a quarter each; the offset down with white and yellow, up with the others
const colour = (n) => { const c = COLOURS[n][1]; return (c >>> 22 & 0xFF) << 16 | (c >>> 12 & 0xFF) << 8 | c >>> 2 & 0xFF; };
const OFFSET = { 1: 0x1D8, 2: 0x028, 3: 0x028, 4: 0x1D8 };
// the threshold by the level's value at ISO 200 (X; the firmware's own table for the picture's size, E144 0x50188b25)
const THRESHOLDS = { 1: 864, 2: 648, 3: 432 };
// a button and the setting of its function by body (finding 187's keys)
const BUTTONS = { E130: ['custom_key', 47], E133: ['custom_key', 47], E140: ['custom_key', 47], E142: ['custom_key', 47], E125: ['ael', 571], E148: ['ael', 1964],
  E118: ['shortcut', 571], E120: ['shortcut', 571], E122: ['exp', 571] };
// the settings' ids where the body has no table that names them (X: the button given the first turns the unit on, and
// each of the others changes its registers here). They stand as on the bodies with names: the colour, the MF assist's
// peaking and the button's function one after the other, and the level and the highlight
const PEAKING_IDS = (colour, level) => ({ MODE_PEAKING_COLOR: colour, MODE_PEAKING_ENABLE: colour + 2, MODE_PEAKING_LEVEL: level, MODE_PEAKING_HIGHLIGHT: level + 1 });
const UNNAMED = { E125: PEAKING_IDS(566, 754), E137: PEAKING_IDS(565, 753), E140: PEAKING_IDS(566, 756), E142: PEAKING_IDS(566, 756),
  E118: PEAKING_IDS(566, 760), E120: PEAKING_IDS(566, 760), E122: PEAKING_IDS(566, 760) };
// the button of a body with the setting of its function and the value that makes it Peaking (test_afplane2.mjs)
export async function peakingButton(model) {
  const { settingNames } = await import('../host/setnames.mjs'), [key, setting] = BUTTONS[model] ?? ['ael', 570];
  return { key, setting, value: UNNAMED[model]?.MODE_PEAKING_ENABLE ?? settingNames(model).resolve('MODE_PEAKING_ENABLE').id };
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const h = (x) => (x === null || x === undefined ? 'unwritten' : '0x' + (x >>> 0).toString(16));
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

export function peaking2Units() {
  const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: 'E144' }, encoding: 'utf8' });
  let res = null;
  try { res = JSON.parse(r.stdout.trim().split('\n').pop() ?? ''); } catch { /* reported below */ }
  if (r.status === 0 && Number.isInteger(res?.checks)) return res;
  return { checks: 1, bad: [`the E144 child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`] };
}

async function child() {
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { compose2 } = await import('../src/dev/vsccompose2.mjs');
  const { STORE_BASE } = await import('../src/dev/vscdefs.mjs');
  const t = tester('E144 (kind 2)'), { ok } = t;
  const BG = 0x80800B, BUF = 0xA1000000, OSD = 0xA1100000, STRIDE = 128, CB = 0x40, CR = 0xC0, X0 = 10, Y0 = 6, W = 24, H = 16, X = 0x1E + X0, Y = 8 + Y0;
  const ys = new Uint8Array(W * H).fill(60), px = (x, y, v) => { ys[y * W + x] = v; };
  px(5, 5, 200); px(10, 5, 0); px(1, 8, 255); px(22, 3, 255);
  for (let y = 9; y < H; y++) for (let x = 14; x < W; x++) px(x, y, 180);
  const ON = { [IMG1.y]: (Y - 2) << 16 | Y - 2, [IMG1.h]: H + 2, [AREA25]: X + 2 << 16 | W - 4, [AREA26]: (Y + 2) << 16 | Y + 2, [AREA27]: H - 4, [PEAK[1]]: 1, [PEAK[2]]: 389, [PEAK[3]]: 389 ^ 0x1FFFFF,
    [PEAK[4]]: colour(3), [PEAK[5]]: colour(4), [PEAK[9]]: 0, ...Object.fromEntries(Object.entries({ ...FILTER, ...CURVE }).map(([n, x]) => [PEAK[+n], x])) };
  // OSD3 over the whole of IMG1 (test_hilight2.mjs has the registers), two opaque pixels: a marked one, a plain one
  const SOLID = [[5, 5], [0, 0]], GUI = 0x112233, BANK = 0x1A00;
  const osd3 = { 0x030: 0x21, 0x04C: OSD, 0x064: 1, 0x0E0: X << 16 | W, 0x0E4: Y << 16 | Y, 0x0E8: H, 0x178: 0, 0x2E8: 0x100, 0x374: 0x10 };
  const compose = (regs = {}, assume = 0) => {
    const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc, ch = v.ch[0], mf = v.mFlags(0), src = new Uint8Array(STRIDE * (H + 2)).fill(255);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { src[STRIDE * j + 2 * i] = ys[j * W + i]; src[STRIDE * j + 2 * i + 1] = i & 1 ? CR : CB; }
    m.dbgWrite(BUF, src);
    const gui = new Uint8Array(64 * H);
    for (const [x, y] of SOLID) gui[64 * y + x] = 1;
    m.dbgWrite(OSD, gui);
    [0x00808010, 0x1F000000 | GUI].forEach((w, k) => { const at = (BANK - STORE_BASE) / 4 + k; (ch.store ??= new Uint32Array(0x1000))[at] = w; v.dbg[v.palFlags(0) + at] = 1; });
    const words = { [VIEW.x]: 0x1E02D0, [VIEW.y]: 0x80008, [VIEW.h]: 0x1E0, 0x190: BG, 0x1B0: 0x111111, 0x068: 1, 0x080: 0, 0x1A4: 3, 0x030: 0x20, 0x038: BUF, 0x050: STRIDE / 64,
      [IMG1.x]: X << 16 | W, [IMG1.y]: Y << 16 | Y, [IMG1.h]: H, 0x104: 0, 0x194: 0x100, ...regs };
    for (const [off, value] of Object.entries(words)) if (value !== null) { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; }
    ch.latched = true;
    v.dbg[V.chanDbg(0, V.CH.ASSUME2)] = assume >>> 8;
    const status = compose2(v, 0), errs = [], notes = [];
    for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12)]);
    for (let k = 0; k < v.dget(V.D.NOTE_TOTAL); k++) if (v.dget(V.D.NOTE_RING + 16 * k) === V.NOTE.ASSUMED) notes.push(v.dget(V.D.NOTE_RING + 16 * k + 8) & 0xFFFF);
    return { status, errs, notes: notes.sort((a, b) => a - b), assumed: v.dget(V.D.HDR + 56), count: v.peakingAssumed(), words: Array.from(v.out.subarray(0, 720 * 40)) };
  };
  const at = (x, y) => (Y0 + y) * 720 + X0 + x, base = compose();
  ok(base.status === 0 && !base.errs.length && base.words[0] === BG && base.words[at(5, 5)] === (CR << 16 | CB << 8 | 200) && base.words[at(4, 16)] === BG, `the composite without the unit: ${base.status} ${JSON.stringify(base.errs)}`);
  const drawn = (what, regs, threshold, offset = 0) => {
    const c = compose({ ...ON, ...regs }, A_PEAK), marks = outline(ys, W, H, threshold), words = base.words.slice();
    let up = 0, down = 0;
    marks.forEach((s, k) => {
      const p = at(k % W, Math.floor(k / W)), w = words[p];
      if (s > 0) up++; else if (s < 0) down++;
      words[p] = s ? colour(s > 0 ? 3 : 4) : w - (w & 0xFF) + Math.max(0, Math.min(255, (w & 0xFF) + offset));
    });
    ok(c.status === 0 && !c.errs.length && up > 0 && down > 0 && same(c.words, words) && c.assumed === A_PEAK && c.count === 1 && same(c.notes, ALL),
      `${what}: status ${c.status} ${JSON.stringify(c.errs)}, ${c.words.filter((x, k) => x !== words[k]).length} pixels wrong; ${up} above and ${down} below, ASSUMED ${h(c.assumed)}, counted ${c.count}, notes ${c.notes.map(h)}`);
    return c.words;
  };
  const T = (n) => ({ [PEAK[2]]: n, [PEAK[3]]: n ^ 0x1FFFFF }), dark = base.words[at(10, 5)];
  const normal = drawn('the level Normal', {}, 389);
  ok(normal[at(5, 5)] === colour(3) && normal[at(10, 5)] === colour(4) && normal[at(1, 8)] === base.words[at(1, 8)], 'the bright pixel shows PEAK4, the dark one PEAK5, one in the 2-pixel border neither');
  // (the edge as in test_peaking.mjs: the dark pixel's sum is -1296, marked at 1294 and not at 1295)
  ok(drawn('at 1294', T(1294), 1294)[at(10, 5)] === colour(4), 'at 1294 the dark pixel is marked');
  { const c = compose({ ...ON, ...T(1295) }, A_PEAK); ok(c.status === 0 && c.words[at(10, 5)] === dark, `at 1295 the dark pixel is not marked: ${h(c.words[at(10, 5)])}`); }
  drawn('the brightness offset down (0x1d8)', { [PEAK[9]]: 0x1D8 }, 389, -40);
  drawn('the brightness offset up (0x028)', { [PEAK[9]]: 0x028 }, 389, 40);
  {
    // under the GUI's planes: OSD3's opaque pixels stay their own, its transparent ones show the marks
    const c = compose({ ...ON, ...osd3 }, A_PEAK), words = normal.slice();
    for (const [x, y] of SOLID) words[at(x, y)] = GUI;
    ok(c.status === 0 && !c.errs.length && c.count === 1 && same(c.words, words) && c.words[at(10, 5)] === colour(4),
      `under an OSD plane: ${c.status} ${JSON.stringify(c.errs)}, ${c.words.filter((x, k) => x !== words[k]).length} pixels wrong; ${[at(5, 5), at(10, 5), at(0, 0)].map((k) => h(c.words[k]))}`);
  }
  // off: PEAK1 and the areas 0, IMG1's own area the request's, the others as they were
  const off = { ...ON, [IMG1.y]: Y << 16 | Y, [IMG1.h]: H, [PEAK[1]]: 0, [AREA25]: 0, [AREA26]: 0, [AREA27]: 0 };
  for (const [what, regs, assume] of [['0, without the opt-in', off, 0], ['0, with it', off, A_PEAK], ['never written', { ...off, [PEAK[1]]: null }, 0]]) {
    const c = compose(regs, assume);
    ok(c.status === 0 && !c.errs.length && same(c.words, base.words) && !c.assumed && !c.notes.length && !c.count, `PEAK1 ${what}: ${c.status} ${JSON.stringify(c.errs)}, notes ${c.notes.map(h)}, counted ${c.count}`);
  }
  const refused = (what, regs, assume, where) => {
    const c = compose({ ...ON, ...regs }, assume);
    ok(c.status === V.E.FEATURE_UNOBSERVED && c.errs.length === 1 && c.errs[0][0] === V.E.FEATURE_UNOBSERVED && c.errs[0][1] === where && !c.count && !c.assumed, `${what} is refused at ${h(where)}: ${c.status} ${JSON.stringify(c.errs)}`);
  };
  refused('on without A-PEAK-2', {}, 0, PEAK[1]);
  refused('on with the other opt-ins only', {}, 0x700, PEAK[1]);
  for (const [reg, x, where] of [[PEAK[1], 0x11], [PEAK[1], 0x10], [PEAK[2], 1 << 20], [PEAK[3], 389], [PEAK[4], 1 << 24], [PEAK[5], 1 << 24], [PEAK[8], 1 << 16], [PEAK[9], 0x200], [PEAK[14], null],
    [AREA25, X << 16 | W], [AREA26, Y << 16 | Y], [AREA27, H], [IMG1.y, Y << 16 | Y, AREA26], [IMG1.h, H, AREA27]]) refused(`${h(reg)} ${h(x)}`, { [reg]: x }, A_PEAK, where ?? reg);
  return { checks: t.checks, bad: t.bad };
}

export async function peaking2Rule() {
  const t = tester('the peaking rule'), { ok } = t, fs = await import('node:fs'), REPO = new URL('../../', import.meta.url).pathname;
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { livePeaking, liveMagnify, enginePeaking, throughFlag } = await import('../src/fw/facts.mjs');
  const { notRun } = await import('./testrun.mjs');
  const read = [];
  ok(livePeaking(new Uint8Array(4096)) === undefined, 'no trace of startMfAssist: no rule');
  // the session's ask goes through the kept answers (src/fw/rules.mjs): else each start reads the whole image again
  const { keepRules } = await import('../src/fw/rules.mjs'), { peakingFns } = await import('../src/lab/lvpeaking.mjs'), small = new Uint8Array(4096), asked = [];
  keepRules({ image: small, of(key) { asked.push(key); return 'kept'; } });
  try { ok(peakingFns(small) === 'kept' && asked.join() === 'livePeaking', `the kept answer: asked for ${asked}`); } finally { keepRules(null); }
  for (const [code, m] of Object.entries(MODELS)) {
    const file = REPO + romPath(m);
    if (!fs.existsSync(file)) { notRun(`the peaking rule on ${code}`, 'its main block is not unpacked'); continue; }
    const img = expandImage(new Uint8Array(fs.readFileSync(file)), { base: m.image_base, preload: [] });
    let F, M;
    try { F = livePeaking(img); M = liveMagnify(img); } catch (e) { ok(false, `${code}: ${e.message}`); continue; }
    read.push(code);
    // (peaking's two requests stand 10 and 11 before magnify's first on every body, in the order end, start)
    ok(F && F.ids.end === F.ids.start - 1 && F.ids.start < M.ids.start && M.ids.start - F.ids.start < 16 && F.arg === 40 && F.colour === 388 && F.get.fn < F.set.fn && F.set.fn < F.send.fn && F.send.fn - F.get.fn < 0x6000, `${code}: ${JSON.stringify(F)}`);
    // (the kind-3 VSC's bodies alone have the image engine's setter; the lab uses the sender's flag there only, test_peaking3.mjs)
    const K = enginePeaking(img), T = throughFlag(img);
    ok(['E118', 'E120', 'E122'].includes(code) ? K?.steps === 11 && K.row === 24 && T?.on === T.none + 31 : K === undefined, `${code}: the engine's setter ${JSON.stringify(K)}, the sender's flag ${JSON.stringify(T)}`);
    if (code !== 'E143') continue;
    // controls: the setter's word changed, and the wrapper gone
    for (const [what, change, want] of [['the setter changed', (x) => { x[F.set.fn - 0x50000000] ^= 1; }, "places of the component's start"],
      ['no wrapper', (x) => { for (let p = x.indexOf(0x82); p >= 0; p = x.indexOf(0x82, p + 1)) if (x[p + 1] === 0x90 && x[p + 2] === 0 && x[p + 3] >= 0xCD) x[p + 1] = 0x91; }, 'places of the wrapper']]) {
      const x = img.slice(); change(x);
      let refused = '';
      try { livePeaking(x); } catch (e) { refused = e.message; }
      ok(refused.includes(`0 ${want}`), `${what} is refused: ${refused}`);
    }
  }
  return { checks: t.checks, bad: t.bad, notes: [`${read.length} bodies read`] };
}

export async function open(device, mutant = null) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, nvram: 'off', device, x_mutant: mutant }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, vsc = lab.sim.m.devices.vsc, m = vsc.ch[0].m;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(800); };
  const id = (n) => { if (typeof n === 'number') return n; if (UNNAMED[MODEL]) return UNNAMED[MODEL][n]; const r = settingNames(MODEL).resolve(n); return r.id ?? r; };
  const set = (n, v) => { pl.run_input({ type: 'token', token: `SET:${id(n)}=${v}` }); if (pl.error) throw pl.error; idle(100); };
  const frame = () => { try { return s.frame()[2]; } catch (e) { return e.message.slice(0, 300); } };
  const reg = (off) => (vsc.dbg[vsc.mFlags(0) + off / 4] ? m[off / 4] : null);
  const img1 = () => { frame(); lab.vsc.set_view(0, 1); try { return lab.compose(device, false, false).words; } finally { lab.vsc.set_view(0, 0x3F); } };
  const [button, setting] = BUTTONS[MODEL] ?? ['ael', 570];
  idle(1000);
  set(setting, id('MODE_PEAKING_ENABLE'));
  key('s1');
  pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 60, iso: 200, aperture: 5.6 } });
  if (pl.error) throw pl.error;
  idle(500);
  // (E118's native lens tells its zoom step late, and the screen then shows the focal length for about a second, X: there
  // until 1 s changes nothing)
  if (MODEL === 'E118') {
    for (let i = 0, last = null; ; i++) {
      const now = frame();
      if (typeof now === 'string' || last !== null && now.length === last.length && now.every((x, k) => x === last[k])) break;
      if (i === 12) throw new Error('the shooting screen does not settle in 12 s after the scene');
      last = now; idle(1000);
    }
  }
  return { MODEL, pl, s, lab, button, key, set, frame, reg, img1 };
}

export async function peaking2Session(device = 'tft') {
  const { MODEL, pl, s, lab, button, key, set, frame, reg, img1 } = await open(device);
  const t = tester(`${MODEL} peaking on the ${device}`), { ok } = t;
  const before = frame(), chart = img1(), x1 = reg(IMG1.x), y1 = reg(IMG1.y), H = reg(IMG1.h), W = x1 & 0xFFFF, X = x1 >>> 16, Y = y1 >>> 16;
  const vw = reg(VIEW.x) & 0xFFFF, at = (k) => (Y - (reg(VIEW.y) >>> 16) + Math.floor(k / W)) * vw + X - (reg(VIEW.x) >>> 16) + k % W;
  const ys = Uint8Array.from({ length: W * H }, (_, k) => chart[at(k)]);
  ok(Array.isArray(before) && ALL.every((o) => reg(o) === null) && !pl.stand_ins_in_use().some((x) => /PEAK/.test(x)), `the live view before the key composes, the unit never written: ${Array.isArray(before) ? 'composes' : before}`);
  const want = (c, level, adjust) => [[IMG1.y, Y - 2 << 16 | Y - 2], [IMG1.h, H + 2], [AREA25, X + 2 << 16 | W - 4], [AREA26, Y + 2 << 16 | Y + 2], [AREA27, H - 4], [PEAK[1], 1], [PEAK[2], THRESHOLDS[level]], [PEAK[3], THRESHOLDS[level] ^ 0x1FFFFF],
    [PEAK[4], colour(c)], [PEAK[5], colour(c)], [PEAK[9], adjust ? OFFSET[c] : 0], ...Object.entries({ ...FILTER, ...CURVE }).map(([n, x]) => [PEAK[+n], x])]
    .filter(([o, x]) => reg(o) !== x).map(([o, x]) => `${h(o)} ${h(reg(o))} not ${h(x)}`);
  const shown = (threshold, c, offset) => {
    const words = Array.from(chart);
    let n = 0;
    outline(ys, W, H, threshold).forEach((k, i) => { if (k) n++; const p = at(i); words[p] = k ? colour(c) : words[p] - ys[i] + Math.max(0, Math.min(255, ys[i] + offset)); });
    return { words, n };
  };
  for (const c of [3, 1, 2, 4]) {
    set('MODE_PEAKING_COLOR', c);
    key(button);
    const f = frame(), bad = want(c, 2, false), w = shown(THRESHOLDS[2], c, 0), i = img1();
    ok(!bad.length && Array.isArray(f), `colour ${c}: ${bad.join(', ') || 'the registers'}, ${Array.isArray(f) ? 'composes' : f}`);
    ok(w.n > 500 && same(i, w.words), `colour ${c}: IMG1 with its outline as by hand: ${w.n} pixels marked, ${i.filter((x, k) => x !== w.words[k]).length} wrong`);
    if (c === 3) {
      const used = pl.stand_ins_in_use();
      ok(['A-PEAK-2', 'S-LVPEAKING'].every((x) => used.includes(x)) && !used.includes('A-PEAK-1'), `A-PEAK-2 and S-LVPEAKING are in the list: ${used.filter((x) => /PEAK/.test(x))}`);
      for (const level of [1, 3]) { set('MODE_PEAKING_LEVEL', level); const b = want(3, level, false); ok(!b.length, `level ${level}: ${b.join(', ')}`); }
      set('MODE_PEAKING_LEVEL', 2);
      set('MODE_PEAKING_HIGHLIGHT', 1);
      const b = want(3, 2, true), a = shown(THRESHOLDS[2], 3, 40), j = img1();
      ok(!b.length && same(j, a.words), `the brightness adjustment: ${b.join(', ') || 'the registers'}, ${j.filter((x, k) => x !== a.words[k]).length} pixels wrong`);
      set('MODE_PEAKING_HIGHLIGHT', 0);
      lab.assume('A-PEAK-2', false, [0]);
      const r = frame();
      lab.assume('A-PEAK-2', true, [0]);
      ok(typeof r === 'string' && /FEATURE_UNOBSERVED/.test(r), `without A-PEAK-2 the frame is refused: ${typeof r === 'string' ? r : 'it composes'}`);
    }
    key(button);
    const back = frame();
    ok(reg(PEAK[1]) === 0 && reg(IMG1.y) === y1 && reg(IMG1.h) === H && Array.isArray(back) && same(img1(), chart), `colour ${c}: the second press ends it: PEAK1 ${h(reg(PEAK[1]))}, ${Array.isArray(back) ? 'composes' : back}`);
    const off = underGui(before, chart, f, i, { back, white: c === 2, overlap: MODEL !== 'E148' });
    ok(off === null, `colour ${c}: the whole frame, with the outline under the GUI, and after the second press: ${off}`);
  }
  ok(s.peak === null && s.lv.egpk === null, 'H-REQ has no peaking after the end');
  pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

// the lab as it was: S-TRAACK answers the two requests
export async function peaking2Control() {
  const { MODEL, pl, s, button, key, frame, reg } = await open('tft', 'no-lvpeaking');
  const t = tester(`${MODEL} peaking, control`), { ok } = t;
  key(button);
  const f = frame();
  ok(!s.peak_flag && reg(PEAK[1]) === null && Array.isArray(f) && !pl.stand_ins_in_use().some((x) => /PEAK/.test(x)), `without S-LVPEAKING the key does nothing: flag ${s.peak_flag}, PEAK1 ${h(reg(PEAK[1]))}, ${Array.isArray(f) ? 'composes' : f}`);
  pl.close_session();
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[2] === '--child') {
  try { console.log(JSON.stringify(await child())); } catch (e) { console.log(e.stack); process.exit(1); }
} else if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--rule', '--session', '--evf', '--control']);
  process.env.OM_EMU_MODEL ??= 'E144';                                   // before src/ is imported, which fixes the model
  const only = process.argv.slice(2), runs = [['--units', 'the kind-2 peaking unit', peaking2Units], ['--rule', 'the peaking rule', peaking2Rule], ['--session', 'peaking in play', () => peaking2Session('tft')],
    ['--evf', 'peaking on the EVF', () => peaking2Session('evf')], ['--control', 'peaking, the control', peaking2Control]];
  let bad = 0;
  for (const [flag, what, run] of runs) {
    if (only.length && !only.includes(flag)) continue;
    const r = await run();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}${r.notes?.length ? ` (${r.notes.join(', ')})` : ''}`);
    r.bad.forEach((x) => console.log('  ', x));
    bad += r.bad.length;
  }
  process.exit(bad ? 1 : 0);
}
