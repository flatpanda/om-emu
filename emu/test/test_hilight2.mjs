// The VSC's highlight and shadow unit in the kind-2 and kind-3 compositor (src/dev/vsccompose2.mjs, A-HILIGHT-3;
// docs/model-survey.md finding 181; the kind-1 one is test_hilight.mjs):
//   hilight2Units     firmware-free, on E144's board (kind 2) and E122's (kind 3), a child each: channel 0's latched bank
//                     as the TFT's open leaves it with IMG1, 16 x 8 pixels, over the background and the unit's registers
//                     in their writers' forms, against the composite without them. Off (HILIGHT1 0 or never written):
//                     the same words, nothing noted or counted, with and without the opt-in. On: the pixels at or above
//                     the highlight's level and at or below the shadow's in the two colours, by hand, at three pairs of
//                     levels, each mode alone, IMG1 scaled, an OSD plane's pixel over a marked one; on kind 2 a
//                     window over a part of the picture and the blink over 12 frames, on kind 3 a blinking mode held
//                     shown. Controls: without the opt-in, and with each register outside its writers' form or never
//                     written, the composite is FEATURE_UNOBSERVED
//   hilight2Session   (the process's model, E144 by default; the TFT, or the EVF with --evf) the camera's own warning in
//                     a play session. The live view of a clipped test chart with 'Highlight & Shadow' on: INFO reaches
//                     the view, IMG1 is the chart with its pixels at 255 and 0 in the two colours, pixel by pixel,
//                     steady, and the next INFO shows the chart again. Playback: INFO's detail view of the chart's
//                     picture shows it plain in the blink's one half and marked in the other, the idle player
//                     publishes the turns; on kind 3 it stays marked. PLAY back's frame has no marks. Controls: without
//                     A-HILIGHT-3 both views are refused, and the shooting screen before and after is not
//   node emu/test/test_hilight2.mjs [--units] [--session] [--evf]       (OM_EMU_MODEL=E148, E139 ..; E144 by default)
import { spawnSync } from 'node:child_process';

const SELF = new URL(import.meta.url).pathname;
const HI = { HILIGHT1: 0x250, HILIGHT2: 0x254, HILIGHT3: 0x258, HILIGHT4: 0x25C }, WIN = { AREA28: 0x320, AREA29: 0x324, AREA30: 0x328, BC3: 0x350 };
const A_ON = 128;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const h = (x) => '0x' + (x >>> 0).toString(16);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

export function hilight2Units() {
  const out = { checks: 0, bad: [] };
  for (const model of ['E144', 'E122']) {
    const r = spawnSync(process.execPath, [SELF, '--child'], { env: { ...process.env, OM_EMU_MODEL: model }, encoding: 'utf8' });
    let res = null;
    try { res = JSON.parse(r.stdout.trim().split('\n').pop() ?? ''); } catch { /* reported below */ }
    if (r.status === 0 && Number.isInteger(res?.checks)) { out.checks += res.checks; out.bad.push(...res.bad); } else {
      out.checks += 1; out.bad.push(`the ${model} child exited ${r.status}: ${(r.stdout + r.stderr).trim().slice(-600)}`);
    }
  }
  return out;
}

async function child() {
  const { createMachine } = await import('../src/machine.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { STORE_BASE } = await import('../src/dev/vscdefs.mjs');
  const { compose2 } = await import('../src/dev/vsccompose2.mjs');
  const kind = BOARD.vsc.kind, t = tester(`${process.env.OM_EMU_MODEL} (kind ${kind})`), { ok } = t;
  const BG = 0x80800B, BUF = 0xA1000000, OSD = 0xA1100000, STRIDE = 128, CB = 0x40, CR = 0xC0, X0 = 10, Y0 = 6;
  const REGS = kind === 2 ? { ...HI, ...WIN } : HI, ALL = Object.values(REGS).sort((a, b) => a - b);
  // IMG1's Y by column: both ends and each side of the levels below
  const YS = [0, 1, 4, 5, 6, 63, 64, 100, 128, 191, 192, 249, 250, 251, 254, 255];
  // the unit as playback's INFO leaves it (X, E144's TFT), the window the video area
  const RUN = { AREA28: 0x1E02D0, AREA29: 0x80008, AREA30: 0x1E0, BC3: 0x1F, HILIGHT1: 0x220, HILIGHT2: 0xFF00, HILIGHT3: 0xD33289, HILIGHT4: 0x6BFF1D };
  const fresh = (unit = {}, assume = 0, over = {}) => {
    const m = createMachine({ rom: new Uint8Array(0x1000) }), v = m.devices.vsc, ch = v.ch[0], mf = v.mFlags(0);
    const src = new Uint8Array(STRIDE * 8);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { src[STRIDE * j + 2 * i] = YS[i]; src[STRIDE * j + 2 * i + 1] = i & 1 ? CR : CB; }
    m.dbgWrite(BUF, src);
    const words = { 0x0F8: 0x1E02D0, 0x0FC: 0x80008, 0x100: 0x1E0, 0x190: BG, ...(kind === 2 ? { 0x1B0: 0x111111, 0x068: 1, 0x080: 0 } : { 0x1B0: 0x111, 0x1B4: 0x11 }), 0x1A4: 3,
      0x030: 0x20, 0x038: BUF, 0x050: STRIDE / 64, 0x0A4: 0x28 << 16 | 16, 0x0A8: 0x0E000E, 0x0AC: 8, 0x104: 0, 0x194: 0x100, ...over };
    for (const [n, off] of Object.entries(REGS)) if (n in unit) words[off] = unit[n];
    for (const [off, value] of Object.entries(words)) if (value !== null) { ch.m[off / 4] = value >>> 0; v.dbg[mf + off / 4] = 1; }
    ch.latched = true;
    v.dbg[V.chanDbg(0, V.CH.ASSUME)] = assume;
    const compose = (frames = 0) => {
      ch.frames = frames;
      const e0 = v.dget(V.D.ERR_TOTAL), n0 = v.dget(V.D.NOTE_TOTAL), on0 = v.dget(V.D.HILIGHT_ON);
      const status = compose2(v, 0), errs = [], notes = [];
      for (let k = e0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * (k % V.D.ERR_SLOTS)), v.dget(V.D.ERR_RING + 32 * (k % V.D.ERR_SLOTS) + 12)]);
      for (let k = n0; k < v.dget(V.D.NOTE_TOTAL); k++) if (v.dget(V.D.NOTE_RING + 16 * k) === V.NOTE.ASSUMED) notes.push(v.dget(V.D.NOTE_RING + 16 * k + 8) & 0xFFFF);
      return { status, errs, notes: notes.sort((a, b) => a - b), assumed: v.dget(V.D.HDR + 56) & A_ON, on: v.dget(V.D.HILIGHT_ON) - on0, words: Array.from(v.out.subarray(0, 720 * 40)) };
    };
    return { m, v, compose };
  };
  const base = fresh().compose();
  ok(base.status === 0 && !base.errs.length && base.words[0] === BG && YS.every((y, i) => base.words[Y0 * 720 + X0 + i] === (CR << 16 | CB << 8 | y)), `the composite without the unit: ${base.status} ${JSON.stringify(base.errs)}`);
  const inPicture = (k) => { const x = k % 720 - X0, y = Math.floor(k / 720) - Y0; return x >= 0 && x < 16 && y >= 0 && y < 8 ? [x, y] : null; };
  const marked = (words, high, low, inside = () => true) => words.map((w, k) => {
    const p = inPicture(k);
    if (!p || !inside(...p)) return w;
    return high !== null && (w & 0xFF) >= high ? RUN.HILIGHT3 : low !== null && (w & 0xFF) <= low ? RUN.HILIGHT4 : w;
  });
  // off
  for (const [what, x, assume] of [['0, without the opt-in', 0, 0], ['0, with it', 0, A_ON], ['never written', null, 0]]) {
    const c = fresh({ ...RUN, HILIGHT1: x }, assume).compose();
    ok(c.status === 0 && !c.errs.length && same(c.words, base.words) && !c.assumed && !c.notes.length && !c.on, `HILIGHT1 ${what}: ${c.status} ${JSON.stringify(c.errs)}, notes ${c.notes.map(h)}, counted ${c.on}`);
  }
  // on, by hand
  const drawn = (what, unit, high, low, inside, over = {}, b = base) => {
    const c = fresh({ ...RUN, HILIGHT1: 0x110, ...unit }, A_ON, over).compose(), want = marked(b.words, high, low, inside);
    ok(b.status === 0 && c.status === 0 && !c.errs.length && same(c.words, want) && !same(want, b.words) && c.assumed === A_ON && same(c.notes, ALL) && c.on === 1,
      `${what}: ${c.status} ${JSON.stringify(c.errs)}, ${c.words.filter((w, k) => w !== want[k]).length} pixels wrong of ${want.filter((w, k) => w !== b.words[k]).length} marked, notes ${c.notes.map(h)}`);
  };
  drawn('both steady at 255 and 0', {}, 255, 0);
  drawn('at 250 and 5', { HILIGHT2: 250 << 8 | 5 }, 250, 5);
  drawn('at the ends 192 and 63', { HILIGHT2: 192 << 8 | 63 }, 192, 63);
  drawn('the highlight alone', { HILIGHT1: 0x100 }, 255, null);
  drawn('the shadow alone', { HILIGHT1: 0x010 }, null, 0);
  {
    // IMG1 at twice its height: the level is compared with the output row's Y, and a marked row is no source of the next
    const over = { 0x0AC: 14, 0x104: 0x10, 0x110: 0x800 }, b = fresh({}, 0, over).compose(), c = fresh({ ...RUN, HILIGHT1: 0x110, HILIGHT2: 192 << 8 | 63 }, A_ON, over).compose();
    const want = b.words.map((w) => (w === BG ? w : (w & 0xFF) >= 192 ? RUN.HILIGHT3 : (w & 0xFF) <= 63 ? RUN.HILIGHT4 : w));
    ok(b.status === 0 && c.status === 0 && same(c.words, want) && want.filter((w, k) => w !== b.words[k]).length === 14 * YS.filter((y) => y >= 192 || y <= 63).length, `twice the height: ${b.status} ${c.status}, ${c.words.filter((w, k) => w !== want[k]).length} pixels wrong`);
  }
  {
    // an OSD plane over the marks: OSD3's opaque pixel stays its own, its transparent ones show the mark
    const sel = kind === 2 ? 0x374 : 0x1B8, bank = kind === 2 ? 0x1A00 : 0xA00, u = fresh({ ...RUN, HILIGHT1: 0x110 }, A_ON, { 0x030: 0x21, 0x04C: OSD, 0x064: 1, 0x0E0: 0x28 << 16 | 16, 0x0E4: 0x0E000E, 0x0E8: 8, 0x178: 0, 0x2E8: 0x100, [sel]: 0x10 });
    const px = new Uint8Array(64 * 8); px[15] = 1; u.m.dbgWrite(OSD, px);
    [0x00808010, 0x1F1122FF].forEach((w, k) => { const at = (bank - STORE_BASE) / 4 + k; (u.v.ch[0].store ??= new Uint32Array(0x1000))[at] = w; u.v.dbg[u.v.palFlags(0) + at] = 1; });
    const c = u.compose(), at = Y0 * 720 + X0;
    ok(c.status === 0 && !c.errs.length && c.words[at + 15] === 0x1122FF && c.words[at + 720 + 15] === RUN.HILIGHT3 && c.words[at] === RUN.HILIGHT4, `under an OSD plane: ${c.status} ${JSON.stringify(c.errs)} ${[15, 735, 0].map((k) => h(c.words[at + k]))}`);
  }
  const blink = fresh(kind === 2 ? { ...RUN, BC3: 3 } : RUN, A_ON), mixed = fresh(kind === 2 ? { ...RUN, HILIGHT1: 0x120, BC3: 3 } : { ...RUN, HILIGHT1: 0x120 }, A_ON), wrong = [];
  for (let k = 0; k < 12; k++) {
    const shown = kind === 3 || Math.floor(k / 3) % 2 === 0, c = blink.compose(k), state = blink.v.hilightBlink(0), d = mixed.compose(k);
    if (c.status || !same(c.words, shown ? marked(base.words, 255, 0) : base.words) || state !== (kind === 3 ? null : shown) || !same(d.words, marked(base.words, 255, shown ? 0 : null))) wrong.push(k);
  }
  ok(!wrong.length, `a blinking mode over 12 frames (kind 3: held shown), wrong at ${wrong.join(' ')}`);
  ok(fresh({ ...RUN, HILIGHT1: 0x110 }, A_ON).v.hilightBlink(0) === null && fresh(RUN, 0).v.hilightBlink(0) === null, 'nothing blinks in the steady modes, nor without the opt-in');
  if (kind === 2) drawn('a window over a part of the picture', { HILIGHT2: 192 << 8 | 63, AREA28: (0x28 + 2) << 16 | 12, AREA29: 0x110011, AREA30: 4 }, 192, 63, (x, y) => x >= 2 && x < 14 && y >= 3 && y < 7);
  // the layer 1 is IMG2, which is not on here (its picture: test_recview.mjs --detail), and its bit alone is off
  for (const [x, on] of [[0x111, 1], [1, 0]]) {
    const b = fresh().compose(), c = fresh({ ...RUN, HILIGHT1: x }, A_ON).compose();
    ok(b.status === 0 && c.status === 0 && same(c.words, b.words) && c.on === on, `HILIGHT1 ${h(x)} leaves IMG1 as it is: ${c.status} ${JSON.stringify(c.errs)}, counted ${c.on}`);
  }
  // refused: without the opt-in, outside the writers' forms, never written
  const refused = (what, unit, assume, off) => {
    const c = fresh({ ...RUN, ...unit }, assume).compose();
    ok(c.status === V.E.FEATURE_UNOBSERVED && c.errs.length === 1 && c.errs[0][0] === V.E.FEATURE_UNOBSERVED && c.errs[0][1] === off && !c.on && !c.assumed,
      `${what} is refused at ${h(off)}: ${c.status} ${JSON.stringify(c.errs)}, counted ${c.on}`);
  };
  refused('on without A-HILIGHT-3', {}, 0, HI.HILIGHT1);
  refused('on with the other opt-ins only', {}, 0x7F, HI.HILIGHT1);
  for (const [n, x] of [['HILIGHT1', 0x112], ['HILIGHT1', 0x330], ['HILIGHT1', 0x130], ['HILIGHT1', 0x1110], ['HILIGHT2', 0x1FF00], ['HILIGHT2', 0xBF00], ['HILIGHT2', 0xFF40], ['HILIGHT2', null],
    ['HILIGHT3', 0x01D33289], ['HILIGHT4', 0x016BFF1D], ['HILIGHT4', null],
    ...(kind === 2 ? [['AREA28', 0x1E0000], ['AREA28', 0x1E02D1], ['AREA28', 0x1D02D0], ['AREA29', 0x80009], ['AREA30', 0x1E1], ['AREA30', 0], ['AREA30', null], ['BC3', 0], ['BC3', 0x11F], ['BC3', null]] : [])]) {
    const area = ['AREA28', 'AREA29', 'AREA30'].includes(n) && x !== null;
    refused(`${n} ${x === null ? 'never written' : h(x)}`, { [n]: x }, A_ON, area ? WIN.AREA28 : REGS[n]);
  }
  return { checks: t.checks, bad: t.bad };
}

// 'Highlight & Shadow' of the live view's first custom information view (MODE_RECINFO_PATTERN_CUSTOM1_HIGHLIGHT_SHADOW):
// the bodies' own setting name, or the id found by watching HILIGHT1 where the image has no table that names it (X)
const WARN = 'MODE_RECINFO_PATTERN_CUSTOM1_HIGHLIGHT_SHADOW', WARN_ID = { E140: 811, E142: 811, E122: 815 };

export async function hilight2Session(device = 'tft') {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { BOARD } = await import('../src/fw/board.mjs');
  const kind = BOARD.vsc.kind, t = tester(`${MODEL} highlight warning, ${device.toUpperCase()}`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device }, env);
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, vsc = lab.sim.m.devices.vsc, m = vsc.ch[0].m, reg = (n) => m[(HI[n] ?? WIN[n]) / 4];
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const gui = () => lab.state_names.get(lab.state());
    const key = (k, hold = 150, rest = 1000) => { s.key(k, 'down'); s.camapp.pump(); idle(hold); s.key(k, 'up'); s.camapp.pump(); idle(rest); return gui(); };
    const frame = () => { try { return s.frame()[2]; } catch (e) { return e.message.slice(0, 200); } };
    const img = () => { lab.vsc.set_view(0, 1); const c = lab.compose(device, false, false); lab.vsc.set_view(0, 0x3F); return c.words; };
    const mark = (words) => words.map((w) => ((w & 0xFF) >= 255 ? reg('HILIGHT3') : (w & 0xFF) === 0 ? reg('HILIGHT4') : w));
    const count = (words, c) => words.reduce((n, w) => n + (w === c ? 1 : 0), 0);
    const without = () => { lab.assume('A-HILIGHT-3', false, [0]); const f = frame(); lab.assume('A-HILIGHT-3', true, [0]); return f; };
    const refused = (f) => typeof f === 'string' && f.includes('FEATURE_UNOBSERVED');
    idle(1000);
    // the live view: a chart two stops over, so that its patches clip at both ends
    pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 60, iso: 200, aperture: 5.6 } });
    if (pl.error) throw pl.error;
    key('s1');
    let warn = WARN_ID[MODEL];
    if (warn === undefined) { const r = settingNames(MODEL).resolve(WARN); warn = r.id ?? r; }
    pl.run_input({ type: 'token', token: `SET:${warn}=1` });
    if (pl.error) throw pl.error;
    frame();
    const chart = img(), plain = without();
    ok(!reg('HILIGHT1') && Array.isArray(plain) && !pl.stand_ins_in_use().includes('A-HILIGHT-3'), `before: HILIGHT1 ${h(reg('HILIGHT1'))}, without the opt-in ${Array.isArray(plain) ? 'composes' : plain}, the stand-in not reported`);
    let n = 0;
    while (n < 6 && !reg('HILIGHT1')) { key('info'); frame(); n += 1; }
    const lv = frame(), lvImg = img(), hi = count(lvImg, reg('HILIGHT3')), lo = count(lvImg, reg('HILIGHT4')), wantLv = mark(chart), lvOff = without();
    const used = pl.stand_ins_in_use();
    ok(reg('HILIGHT1') === 0x110 && Array.isArray(lv) && lvImg.length === lv.length && same(lvImg, wantLv) && hi > 5000 && lo > 500 && count(lv, reg('HILIGHT3')) > 1000 && s.hilight_blink() === null
      && used.includes('A-HILIGHT-3') && !used.includes('A-HILIGHT-2') && !used.includes('A-HILIGHT-1'),
      `the live view's warning after ${n} INFO: HILIGHT1 ${h(reg('HILIGHT1'))}, ${Array.isArray(lv) ? 'composes' : lv}, ${lvImg.filter((w, k) => w !== wantLv[k]).length} of ${lvImg.length} pixels not as by hand (${hi} highlight, ${lo} shadow), ${used.filter((x) => /HILIGHT/.test(x))}`);
    ok(refused(lvOff), `the live view's warning without A-HILIGHT-3 is refused: ${Array.isArray(lvOff) ? 'composes' : lvOff}`);
    key('info');
    const next = frame(), nextImg = img();
    ok(reg('HILIGHT1') === 0 && Array.isArray(next) && same(nextImg, chart), `INFO again: HILIGHT1 ${h(reg('HILIGHT1'))}, ${Array.isArray(next) ? 'composes' : next}, ${nextImg.filter((w, k) => w !== chart[k]).length} pixels off the chart`);
    // playback
    // (the keys as the player's, so that the capture keeps its scene)
    const press = (id, action, ms) => { pl.run_input({ type: 'key', id, action }); s.camapp.pump(); if (pl.error) throw pl.error; idle(ms); };
    press('s1', 'down', 600); press('s2', 'down', 700); press('s2', 'up', 100); press('s1', 'up', 2000);
    key('play'); frame();
    const detail = key('info'), first = frame();
    ok(detail === 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL' && reg('HILIGHT1') === 0x220 && Array.isArray(first), `${detail}: HILIGHT1 ${h(reg('HILIGHT1'))}, ${Array.isArray(first) ? 'composes' : first}`);
    // the picture (S-PLAYVIEW: its file on the card) in both halves of the blink. The lab's file holds each 8 x 8 block's
    // mean, so the chart's darkest patch, until 2026-12-27 noise about Y 11 with pixels at 0, has none at 0 here (X:
    // E122 4125 before, 0 since, lowest 1): the shadow's marks are the live view's and the unit's to show
    let raw = [], on = [];
    if (kind === 2) {
      const halves = {};
      for (let k = 0; k < 40 && !(halves.true && halves.false); k++) { frame(); halves[s.hilight_blink()] ??= img(); idle(50); }
      raw = halves.false ?? []; on = halves.true ?? [];
    } else {
      // no blink register: held shown; the picture without marks by the latched mode word cleared for one composite
      on = img();
      const x = m[HI.HILIGHT1 / 4];
      m[HI.HILIGHT1 / 4] = 0; raw = img(); m[HI.HILIGHT1 / 4] = x;
      ok(s.hilight_blink() === null, 'no blink reported');
    }
    const want = mark(raw), hiN = count(want, reg('HILIGHT3')) - count(raw, reg('HILIGHT3')), loN = count(want, reg('HILIGHT4')) - count(raw, reg('HILIGHT4'));
    ok(raw.length === lv.length && same(on, want) && hiN > 500 && loN < raw.length / 4, `the detail view ${kind === 2 ? 'in the blink\'s two halves' : 'held marked'}: ${raw.length} and ${on.length} pixels, ${on.filter((w, k) => w !== want[k]).length} not as by hand (${hiN} highlight, ${loN} shadow; BC3 ${kind === 2 ? h(reg('BC3')) : 'none'})`);
    if (kind === 2) {
      pl.publish_frame();
      const seen = new Set();
      for (let k = 0; k < 24; k++) { const mk = pl.marks(); s.idle_slice(lab.lab_time() + 50e6); pl.after_lab_time(mk); seen.add(pl.frame[3]); }
      ok(seen.size === 2, `1.2 s idle in the detail view publish ${seen.size} different frames`);
    }
    const off = without();
    ok(refused(off), `the detail view without A-HILIGHT-3 is refused: ${Array.isArray(off) ? 'composes' : off}`);
    const back = key('play'), f = without();
    ok(back === 'SS_COMMON/ID_ST_CA_REQ_DISP' && reg('HILIGHT1') === 0 && Array.isArray(f) && Array.isArray(frame()), `PLAY back: ${back}, HILIGHT1 ${h(reg('HILIGHT1'))}, ${Array.isArray(f) ? 'composes' : f} without the opt-in too`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 800)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

if (process.argv[2] === '--child') {
  try { console.log(JSON.stringify(await child())); } catch (e) { console.log(e.stack); process.exit(1); }
} else if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--session', '--evf']);
  process.env.OM_EMU_MODEL ??= 'E144';                                   // before src/ is imported, which fixes the model
  const only = process.argv.slice(2), runs = [['--units', 'the kind-2 and kind-3 highlight unit', hilight2Units], ['--session', 'the highlight warning in play', () => hilight2Session('tft')],
    ['--evf', 'the highlight warning on the EVF', () => hilight2Session('evf')]];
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
