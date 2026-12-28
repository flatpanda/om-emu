// Peaking: the application's key to the VSC's peaking unit (docs/hle-gaps/4.2.md 4.2.16; src/lab/play.mjs egpk_now,
// src/dev/vsccompose.mjs peakForm and peakPlane, A-PEAK-1)
//   peakingUnits     (no session; the firmware image alone, for the machine) the composite of an IMG1 plane with the
//                    unit's registers as the firmware leaves them (X, E143's TFT): shown at its place, though its
//                    area starts two lines earlier; both signs of the filter, each with its own colour; the
//                    threshold's edge; the 2-pixel border; the brightness offset both ways; an OSD plane's
//                    pixel over a marked one; off, the registers it was left with. Controls: without the opt-in both
//                    are refused, and so is each register outside its writers' form. The same picture on the EVF's
//                    channel in the two-field scan (A-EVFFIELDS-1), each field with its own outline
//   peakingSession   the body's own: a button set to Peaking, pressed in the live view. CapThr's colour (+388, at its
//                    setter's entry) and PEAK1-14, PEAKAREA1-3 and IMG1AREA2 pinned for each colour, the threshold
//                    for each level, the offset with 'Image Brightness Adj.' on; the live view composes with the
//                    outline, the frame's other pixels as before but for the GUI's own changes (underGui); the second
//                    press gives the frame of before.
//                    Controls: the mutant peaking-unsent (H-REQ without the peaking, the lab before 4.2.16) leaves
//                    PEAK1 unwritten while the application has its colour set, and without A-PEAK-1 the frame is
//                    refused by the unit's registers
//   peakingFields    the EVF at Frame Rate High, its two-field scan: the unit's registers as the firmware writes them there
//                    (y and height halved, the 2 lines and 2 pixels not), and IMG1 with each field's own outline
//   peakingHdmi      an HDMI monitor plugged in, the live view on it and on the TFT: the key puts the same unit on channel 0
//                    (src/lab/hdmilv.mjs), with the monitor's own IMG1 outlined as by hand and each new level sent; the
//                    second press ends it; with MODE_HDMI_OUTPUT 1 channel 0 has no peaking (docs/hle-gaps/4.2.md 4.2.22).
//                    Control: without A-PEAK-1 on channel 0 its composite is refused
//   node emu/test/test_peaking.mjs [--units] [--session] [--evf] [--fields] [--hdmi] [--control]       (OM_EMU_MODEL=E146, E147)
const PEAKAREA1 = 0x480, PEAK1 = 0x5E0, IMG1AREA2 = 0x430, A_PEAK = 0x800;
const peak = (n) => PEAK1 + 4 * (n - 1);
const ALL = [0, 4, 8].map((o) => PEAKAREA1 + o).concat(Array.from({ length: 14 }, (_, i) => peak(i + 1)));
const STORED = ALL.filter((o) => o !== PEAK1);            // (PEAK1 is a register the model reads)
// [CapThr's colour, PEAK4 and PEAK5, PEAK9 with the brightness adjustment on] by the setting's value
export const COLOURS = { 1: [2, 0x200803FC, 0x760], 2: [1, 0x20080000, 0x0A0], 3: [3, 0x3FC54130, 0x0A0], 4: [4, 0x25000384, 0x760] };
export const FILTER = { 6: 0xFEFAFA24, 7: 0x00FEFF, 8: 0 };      // 36, -6, -6, -2 | -1, -2, 0 | 0, 0
export const CURVE = { 10: 0x9A, 11: 0x7ED1002C, 12: 0x86FF0086, 13: 0x86FF0086, 14: 0x86FF0086 };
// the button given the peaking, and its setting: the front one; the OM-3 has none (its 571 takes no value), its +/- does
const BUTTONS = { E147: ['exp', 'MODE_CUSTOM_SW_1'] }, FRONT = ['front1', 'MODE_CUSTOM_SW_6'];
export const THRESHOLDS = { 1: 518, 2: 389, 3: 259 };            // by the level's value, at ISO 100 to 800
const HDMI_THRESHOLDS = { 1: 432, 2: 324, 3: 216 };       // those of the monitor's 1440 x 1080 (X)
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const h = (x) => '0x' + (x >>> 0).toString(16);
// PEAKAREA1's x for a plane at x: 2 pixels in, less the channel's lead (46 where IMG1HDLY, 0x580, is 0: E147's EVF)
const peakX = (x, delay) => x + 2 - 46 + delay & 0x1FFF;
const word = (c) => (c >>> 22 & 0xFF) << 16 | (c >>> 12 & 0xFF) << 8 | c >>> 2 & 0xFF;
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};
// The outline by hand, for the firmware's one filter written out: the centre 36, the four beside it -6, the four two away
// -2, the four diagonal ones -1, of the Y through the curve; true where |sum| is past the threshold, with its sign
const curved = (y) => (y < 209 ? y * 77 >> 7 : y < 255 ? 126 + ((y - 209) * 22 >> 7) : 134);
// (fields 2: each field's lines by themselves, put back together)
export function outline(ys, w, H, threshold, fields = 1) {
  if (fields === 2) {
    const out = new Int8Array(w * H);
    for (const f of [0, 1]) {
      const own = new Uint8Array(w * H / 2);
      for (let y = 0; y < H / 2; y++) own.set(ys.subarray((2 * y + f) * w, (2 * y + f + 1) * w), y * w);
      const marks = outline(own, w, H / 2, threshold);
      for (let y = 0; y < H / 2; y++) out.set(marks.subarray(y * w, (y + 1) * w), (2 * y + f) * w);
    }
    return out;
  }
  const at = (x, y) => curved(ys[y * w + x]), out = new Int8Array(w * H);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < w - 2; x++) {
    const sum = 36 * at(x, y) - 6 * (at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1))
      - 2 * (at(x - 2, y) + at(x + 2, y) + at(x, y - 2) + at(x, y + 2))
      - (at(x - 1, y - 1) + at(x + 1, y - 1) + at(x - 1, y + 1) + at(x + 1, y + 1));
    out[y * w + x] = sum > threshold ? 1 : sum < -threshold - 1 ? -1 : 0;
  }
  return out;
}
// The whole frame f with the unit on, against before (the frame without it) and IMG1 alone without it and with it
// (chart, now): the marks lie under the GUI's planes. Where before is the bare picture f is the outlined one (but for a
// few pixels of the GUI's that look like the picture); elsewhere the GUI's pixel is as before, or gone (the TFT's and
// HDMI's histogram while the peaking is on, X; at most 575 pixels show another line of the GUI's that it covered, X),
// or blended over a mark, and never the bare mark. back, the frame after the unit's end, is before but for what the GUI
// changed meanwhile, which f has as well (E144's TFT, X). white: the marks are white, as pixels of the GUI's are.
// overlap: a mark lies under the GUI (E148's screen and E146's viewfinder have none there, X; the units have it on both
// kinds of VSC). A line on what is wrong, or null
export function underGui(before, chart, f, now, { back = null, white = false, overlap = true } = {}) {
  const n = { picture: 0, gui: 0, bare: 0, back: 0, over: 0 };
  for (let k = 0; k < f.length; k++) {
    const mark = now[k] !== chart[k], bare = mark && f[k] === now[k];
    if (back && back[k] !== before[k] && (back[k] !== f[k] || bare)) n.back++;
    if (before[k] === chart[k]) { if (f[k] !== now[k]) n.picture++; continue; }
    if (mark) { n.over++; if (bare && !white) n.bare++; continue; }
    if (f[k] !== before[k] && f[k] !== now[k] && f[k] !== back?.[k]) n.gui++;
  }
  const good = f.length === before.length && f.length === chart.length && n.picture <= 8 && n.gui <= 600 && !n.bare && !n.back && (n.over > 0) === overlap;
  return good ? null : `of ${f.length} pixels ${n.picture} of the picture and ${n.gui} of the GUI differ, ${n.bare} of ${n.over} of the GUI over a mark show the mark, ${n.back} are not back`;
}

export async function peakingUnits() {
  const t = tester('peaking unit'), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const IMG = 0xA0100000, OSD = 0xA0200000, BG = 0x00808010, CB = 0x40, CR = 0xC0, W = 24, H = 16, X0 = 4, Y0 = 6, VW = 64, VH = 32;
  const rom = (await import('../checks/lib/env.mjs')).loadImage();
  // the picture: grey 60 with a bright and a dark pixel, a bright block at a border and a step
  const ys = new Uint8Array(W * H).fill(60);
  const px = (x, y, v) => { ys[y * W + x] = v; };
  px(5, 5, 200); px(10, 5, 0); px(1, 8, 255); px(22, 3, 255);
  for (let y = 9; y < H; y++) for (let x = 14; x < W; x++) px(x, y, 180);
  const ON = { [IMG1AREA2]: 4 + Y0 - 2 << 16 | H + 2, [PEAKAREA1]: 40 + X0 + 2 << 16 | W - 4, [PEAKAREA1 + 4]: 4 + Y0 + 2 << 16 | H - 4, [PEAKAREA1 + 8]: 4 + Y0 + 2,
    [PEAK1]: 1, [peak(2)]: 389, [peak(3)]: 389 ^ 0x1FFFFF, [peak(4)]: COLOURS[3][1], [peak(5)]: COLOURS[4][1], [peak(9)]: 0,
    ...Object.fromEntries(Object.entries({ ...FILTER, ...CURVE }).map(([n, x]) => [peak(+n), x])) };
  // OSD1 over the whole of IMG1, on the TFT's channel, with two opaque pixels: on a marked pixel and on a plain one
  const SOLID = [[5, 5], [0, 0]], GUI = 0x112233;
  const osd1 = { 0x060: 0x24, 0x39C: OSD >>> 4, 0x3B4: 8, 0x3CC: 8, 0x450: 40 + X0 << 16 | W, 0x454: 4 + Y0 << 16 | H, 0x4D0: 0x10F, 0x534: 0, 0x62C: 0x100, 0x4400: 0x00808010, 0x4404: 0x1F000000 | GUI };
  const compose = (regs, assume, C = 2) => {
    const v = createMachine({ rom }).devices.vsc, reg = (off, x) => v.write(C * V.CHAN_STRIDE + off, x, 4, false);
    v.dset(V.chanDbg(C, V.CH.LINE_NS), 1000);
    // the TFT open's A13 values and the registers the model reads (test_hilight.mjs has the same)
    for (const [off, x] of [[0x004, 0x1C0], [0x008, 1], [0x03C, 0x4000], [0x044, 0x4000], [0x428, 8], [0x580, 0x2E], [0x584, 0x2E],
      [0x588, 0x2E], [0x58C, 0x2E], [0x590, 0x30], [0x594, 0x32], [0x598, 0x2E], [0x5A0, 0x100], [0x5A8, 0x100], [0x5AC, 0x100],
      [0x5B0, 0x100], [0x5B4, 0x100], [0x720, 1 << 24], [0x728, 100], [0x420, 40 << 16 | VW], [0x424, 4 << 16 | VH], [0x63C, BG],
      [0x61C, 8], [0x638, 0x111111], [0x4C0, 0], [0x40C, 0x111], [0x410, 0x11], [0x4E0, 0], [0x060, 0x20], [0x42C, 40 + X0 << 16 | W],
      [IMG1AREA2, 4 + Y0 << 16 | H], [0x390, IMG >>> 4], [0x3A8, 8], [0x3C0, 8], [0x400, 0], [0x620, 0x100], [0x4F0, 0]]) reg(off, x);
    const img = new Uint8Array(128 * (H + 2));
    for (let j = 0; j < H + 2; j++) for (let i = 0; i < W; i++) { img[128 * j + 2 * i] = j < H ? ys[j * W + i] : 255; img[128 * j + 2 * i + 1] = i & 1 ? CR : CB; }
    v.bus.write(IMG, img);
    const gui = new Uint8Array(128 * H);                                     // (OSD1's picture, shown where regs turn it on)
    for (const [x, y] of SOLID) gui[128 * y + x] = 1;
    v.bus.write(OSD, gui);
    for (const [off, x] of Object.entries(regs)) if (x !== null) reg(+off, x);
    v.dbg[V.chanDbg(C, V.CH.ASSUME2)] = assume >>> 8;
    const bell = (cmd) => { v.doorbell(0, cmd | C << 8, 4, false); return v.dget(V.D.LAST_RESULT); };
    bell(4); bell(2);
    const status = bell(3), hd = (i) => v.dget(V.D.HDR + 4 * i), errs = [];
    for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12)]);
    return { status, errs, refused: errs.filter(([e]) => e === V.E.FEATURE_UNOBSERVED).map(([, o]) => o).sort((a, b) => a - b), assumed: hd(14),
      drawn: hd(7), words: Array.from(v.out.subarray(0, VW * VH)), count: v.peakingAssumed() };
  };
  const base = compose({}, 0);
  ok(base.status === 0 && !base.errs.length && base.words[(Y0 + 5) * VW + X0 + 5] === (CR << 16 | CB << 8 | 200), `the composite without the unit: ${base.status}, ${base.errs.length} errors`);
  const want = (threshold, up, down, offset) => {
    const marks = outline(ys, W, H, threshold), words = base.words.slice();
    let n = 0, m = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const at = (Y0 + y) * VW + X0 + x, s = marks[y * W + x], c = words[at];
      if (s > 0) n++; else if (s < 0) m++;
      words[at] = s > 0 ? up : s < 0 ? down : c - (c & 0xFF) + Math.max(0, Math.min(255, (c & 0xFF) + offset));
    }
    return { words, n, m };
  };
  const drawn = (what, regs, threshold, offset = 0, up = word(COLOURS[3][1]), down = word(COLOURS[4][1])) => {
    const c = compose({ ...ON, ...regs }, A_PEAK), w = want(threshold, up, down, offset);
    ok(c.status === 0 && !c.errs.length && c.assumed === A_PEAK && c.count === 1 && w.n > 0 && w.m > 0 && same(c.words, w.words),
      `${what}: status ${c.status}, ${c.errs.length} errors, ${c.words.filter((x, k) => x !== w.words[k]).length} pixels wrong; ${w.n} above and ${w.m} below, ASSUMED ${h(c.assumed)}`);
    return w;
  };
  const at = (n) => ({ [peak(2)]: n, [peak(3)]: n ^ 0x1FFFFF });
  const normal = drawn('the level Normal', {}, 389);
  ok(normal.words[(Y0 + 5) * VW + X0 + 5] === word(COLOURS[3][1]) && normal.words[(Y0 + 5) * VW + X0 + 10] === word(COLOURS[4][1]), 'the bright pixel shows PEAK4 and the dark one PEAK5');
  ok(normal.words[(Y0 + 8) * VW + X0 + 1] === base.words[(Y0 + 8) * VW + X0 + 1], 'the bright pixel in the 2-pixel border is not marked');
  // the threshold's edge: the dark pixel's sum is 36 x (0 - curved(60)) = -1296, marked at 1294 and not at 1295 (-T - 1 is
  // the last one inside); the bright pixel's 36 x (120 - 36) = 3024
  ok(outline(ys, W, H, 1294)[5 * W + 10] === -1 && outline(ys, W, H, 1295)[5 * W + 10] === 0, 'the edge by hand');
  drawn('at 1294', at(1294), 1294);
  {
    const c = compose({ ...ON, ...at(1295) }, A_PEAK), p = (Y0 + 5) * VW + X0 + 10;
    ok(c.status === 0 && c.words[p] === base.words[p], `at 1295 the dark pixel is not marked: ${h(c.words[p])}`);
  }
  drawn('the brightness offset down (0x760)', { [peak(9)]: 0x760 }, 389, -40);
  drawn('the brightness offset up (0x0a0)', { [peak(9)]: 0x0A0 }, 389, 40);
  {
    // under the GUI's planes: OSD1's opaque pixels stay their own, its transparent ones show the marks
    const c = compose({ ...ON, ...osd1 }, A_PEAK), words = normal.words.slice(), p = (x, y) => (Y0 + y) * VW + X0 + x;
    for (const [x, y] of SOLID) words[p(x, y)] = GUI;
    ok(c.status === 0 && !c.errs.length && c.count === 1 && same(c.words, words) && c.words[p(10, 5)] === word(COLOURS[4][1]),
      `under an OSD plane: status ${c.status}, ${JSON.stringify(c.errs)}, ${c.words.filter((x, k) => x !== words[k]).length} pixels wrong; ${[p(5, 5), p(10, 5), p(0, 0)].map((k) => h(c.words[k]))}`);
  }
  // off: PEAK1 and the areas 0, IMG1's area the request's, the others as they were
  const off = { ...ON, [IMG1AREA2]: 4 + Y0 << 16 | H, [PEAK1]: 0, [PEAKAREA1]: 0, [PEAKAREA1 + 4]: 0, [PEAKAREA1 + 8]: 0 }, o = compose(off, A_PEAK);
  ok(o.status === 0 && !o.errs.length && same(o.words, base.words) && o.assumed === A_PEAK, `off is the composite without the unit: ${o.status}`);
  // the EVF's channel, its open the model's: E147's has 0x580..0x58c = 0 and a lead of 46 taken off PEAKAREA1's x
  const lead = MODEL_INFO.vsc_features?.[0x580]?.[0] === 0 ? 46 : 0, evf = (l) => ({ [PEAKAREA1]: peakX(40 + X0, 46 - l) << 16 | W - 4 });
  const open = lead ? { 0x428: 0x22, ...Object.fromEntries([0x580, 0x584, 0x588, 0x58C, 0x598].map((o) => [o, 0])) } : { 0x428: 0x29 };
  {
    const c = compose({ ...ON, ...open, ...evf(lead) }, A_PEAK, 1), w = want(389, word(COLOURS[3][1]), word(COLOURS[4][1]), 0);
    ok(c.status === 0 && c.count === 1 && same(c.words, w.words), `on the EVF's channel, lead ${lead}: status ${c.status}, ${c.words.filter((x, k) => x !== w.words[k]).length} pixels wrong, refused ${c.refused.map(h)}`);
    const r = compose({ ...ON, ...open, ...evf(46 - lead) }, A_PEAK, 1);
    ok(r.status === V.E.FEATURE_UNOBSERVED && r.count === 0, `the area with the other open's lead is refused: ${r.status}, ${r.refused.length} registers`);
  }
  // two fields on the EVF's channel: SYNC1, 2 and 4 as test_evffields.mjs has them, each y and height halved, AREA3 the y
  const FIELDS = 0x100, two = { ...open, 0x720: 1, 0x428: 4, 0x728: 57, 0x730: 58, 0x424: 4 << 16 | VH / 2, [IMG1AREA2]: 4 + Y0 / 2 << 16 | H / 2, 0x434: 4 + Y0 / 2 };
  const twoOn = { ...ON, ...two, ...evf(lead), [IMG1AREA2]: 4 + Y0 / 2 - 2 << 16 | H / 2 + 2, 0x434: 4 + Y0 / 2 - 2, [PEAKAREA1 + 4]: 4 + Y0 / 2 + 2 << 16 | H / 2 - 4, [PEAKAREA1 + 8]: 4 + Y0 / 2 + 2 };
  {
    const plain = compose(two, FIELDS, 1), c = compose(twoOn, FIELDS | A_PEAK, 1), marks = outline(ys, W, H, 389, 2), one = outline(ys, W, H, 389);
    const words = plain.words.slice();
    marks.forEach((s, k) => { if (s) words[(Y0 + Math.floor(k / W)) * VW + X0 + k % W] = word(COLOURS[s > 0 ? 3 : 4][1]); });
    ok(plain.status === 0 && plain.words[(Y0 + 5) * VW + X0 + 5] === (CR << 16 | CB << 8 | 200), `two fields without the unit: ${plain.status}, ${JSON.stringify(plain.errs)}`);
    ok(c.status === 0 && !c.errs.length && c.assumed === (FIELDS | A_PEAK) && same(c.words, words),
      `two fields: status ${c.status}, ${JSON.stringify(c.errs)}, ${c.words.filter((x, k) => x !== words[k]).length} pixels wrong, ASSUMED ${h(c.assumed)}`);
    ok(marks.some((s) => s) && !same(marks, one), 'the outline of the fields is not the progressive one');
    const bad = compose({ ...twoOn, 0x434: 4 + Y0 / 2 }, FIELDS | A_PEAK, 1);
    ok(bad.errs.length === 1 && bad.errs[0][0] === V.E.FIELD_MODE && bad.errs[0][1] === 0x434, `the second field at the request's own line is refused: ${JSON.stringify(bad.errs)}`);
  }
  // controls
  for (const [what, regs] of [['on', ON], ['off', off]]) {
    const c = compose(regs, 0);
    ok(c.status === V.E.FEATURE_UNOBSERVED && same(c.refused, STORED) && c.count === 0, `${what} without A-PEAK-1 is refused at the unit's registers: ${c.status}, ${c.refused.map(h)}`);
  }
  for (const [off2, x] of [[PEAK1, 0x11], [PEAK1, 0x10], [peak(3), 389], [peak(4), 1 << 30], [peak(7), 1 << 24], [peak(8), 1 << 16], [peak(9), 0x800],
    [PEAKAREA1, 40 + X0 << 16 | W], [PEAKAREA1 + 8, 4 + Y0], [IMG1AREA2, 4 + Y0 << 16 | H], [peak(14), null]]) {
    const c = compose({ ...ON, [off2]: x }, A_PEAK);
    ok(c.status === V.E.FEATURE_UNOBSERVED && c.refused.length >= STORED.length - 1 && c.count === 0, `${h(off2)} ${x === null ? 'never written' : h(x)} is refused: ${c.status}, ${c.refused.length} registers`);
  }
  {
    // (with its own complement in PEAK3, so that its width alone is wrong)
    const c = compose({ ...ON, ...at(1 << 20) }, A_PEAK);
    ok(c.status === V.E.FEATURE_UNOBSERVED && same(c.refused, STORED) && c.count === 0, `a threshold of 21 bits with its complement is refused: ${c.status}, ${c.refused.length} registers`);
  }
  return { checks: t.checks, bad: t.bad };
}

const env = async () => {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  return { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
};
async function open(device, mutant = null, hdmi = false) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device, x_mutant: mutant, ...(hdmi ? { hdmi: 'on' } : {}) }, await env());
  pl.open_session();
  const s = pl.session, lab = s.lab, C = device === 'tft' ? 2 : 1, vsc = lab.sim.m.devices.vsc, m = vsc.ch[C].m;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (k, rest = 800) => { s.key(k, 'down'); s.camapp.pump(); idle(150); s.key(k, 'up'); s.camapp.pump(); idle(rest); };
  const id = (n) => { const r = settingNames(MODEL).resolve(n); return r.id ?? r; };
  const set = (n, v) => { pl.run_input({ type: 'token', token: `SET:${id(n)}=${v}` }); if (pl.error) throw pl.error; idle(100); };
  // the frame's words, or the refusal's text
  const frame = () => { try { return s.frame()[2]; } catch (e) { return e.message; } };
  const reg = (off) => (vsc.dbg[vsc.mFlags(C) + off / 4] ? m[off / 4] : null);
  // CapThr's colour (+388) as its setter gets it, the setter found by its form (E143 0x50bcfaf4, D): `mov d0,(388,a0);
  // retf`, and after it the setter of the status word +392 by its mask 15
  const image = Buffer.from(lab.image), form = Buffer.from('fa108401de0000cf80fad0880178a00fc906', 'hex'), hit = image.indexOf(form);
  if (hit < 0 || image.indexOf(form, hit + 1) >= 0) throw new Error(`${MODEL}: CapThr's colour setter is not at one place`);
  const colours = [];
  lab.observe(0x50000000 + hit, (l, r) => colours.push(r.d0 >>> 0), 'T-PEAKCOLOUR');
  const [button, setting] = BUTTONS[MODEL] ?? FRONT;
  idle(1000);
  set(setting, id('MODE_PEAKING_ENABLE'));
  key('s1');
  pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 60, iso: 200, aperture: 5.6 } });
  if (pl.error) throw pl.error;
  idle(500);
  return { MODEL, pl, s, lab, C, colours, button, idle, key, set, frame, reg };
}

export async function peakingSession(device = 'tft') {
  const { MODEL, pl, s, lab, C, colours, button, key, set, frame, reg } = await open(device);
  const t = tester(`${MODEL} peaking on the ${device}`), { ok } = t;
  // IMG1 alone (the lab's view mask), as its Y and words
  const img1 = () => {
    frame();
    lab.vsc.set_view(C, 1);
    const c = lab.compose(device, false, false);
    lab.vsc.set_view(C, 0x3F);
    return c.words;
  };
  const area = reg(IMG1AREA2), x1 = reg(0x42C), ox = reg(0x420) >>> 16, oy = reg(0x424) >>> 16, vw = reg(0x420) & 0xFFFF;
  const W = x1 & 0xFFFF, H = area & 0xFFFF, X = x1 >>> 16, Y = area >>> 16;
  const before = frame(), chart = img1(), ys = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) ys[j * W + i] = chart[(Y - oy + j) * vw + X - ox + i];
  const shown = (threshold, colour, offset) => {
    const marks = outline(ys, W, H, threshold), words = Array.from(chart), c = word(COLOURS[colour][1]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const at = (Y - oy + j) * vw + X - ox + i;
      words[at] = marks[j * W + i] ? c : words[at] - ys[j * W + i] + Math.max(0, Math.min(255, ys[j * W + i] + offset));
    }
    return { words, n: marks.reduce((k, m) => k + (m ? 1 : 0), 0) };
  };
  ok(typeof before !== 'string' && ALL.every((o) => reg(o) === null), `the live view before the key composes, the unit never written: ${typeof before === 'string' ? before.slice(0, 200) : 'composes'}`);
  // the registers the TH API leaves for a colour, a level and the brightness adjustment
  const want = (colour, level, adjust) => new Map([[PEAKAREA1, peakX(X, reg(0x580)) << 16 | W - 4], [PEAKAREA1 + 4, Y + 2 << 16 | H - 4], [PEAKAREA1 + 8, Y + 2], [IMG1AREA2, Y - 2 << 16 | H + 2],
    [PEAK1, 1], [peak(2), THRESHOLDS[level]], [peak(3), THRESHOLDS[level] ^ 0x1FFFFF], [peak(4), COLOURS[colour][1]], [peak(5), COLOURS[colour][1]],
    [peak(9), adjust ? COLOURS[colour][2] : 0], ...Object.entries({ ...FILTER, ...CURVE }).map(([n, x]) => [peak(+n), x])]);
  const wrong = (w) => [...w].filter(([o, x]) => reg(o) !== x).map(([o, x]) => `${h(o)} ${reg(o) === null ? 'unwritten' : h(reg(o))} not ${h(x)}`);
  for (const colour of [1, 2, 3, 4]) {
    set('MODE_PEAKING_COLOR', colour);
    colours.length = 0;
    key(button);
    const f = frame(), bad = wrong(want(colour, 2, false));
    ok(colours.at(-1) === COLOURS[colour][0], `colour ${colour}: the key gives CapThr ${COLOURS[colour][0]}: ${JSON.stringify(colours)}`);
    ok(!bad.length, `colour ${colour}: the unit's registers: ${bad.join(', ')}`);
    ok(typeof f !== 'string', `colour ${colour}: the live view composes: ${typeof f === 'string' ? f.slice(0, 300) : 'yes'}`);
    const now = img1();
    if (colour === 3) {
      const w = shown(THRESHOLDS[2], 3, 0), i = now;
      ok(w.n > 5000 && same(i, w.words), `IMG1 with its outline as by hand: ${w.n} pixels marked, ${i.filter((x, k) => x !== w.words[k]).length} wrong`);
      ok(pl.stand_ins_in_use().includes('A-PEAK-1'), 'A-PEAK-1 is in the list');
      for (const level of [1, 3]) {
        set('MODE_PEAKING_LEVEL', level);
        const b = wrong(want(3, level, false));
        ok(!b.length, `level ${level}: ${b.join(', ')}`);
      }
      set('MODE_PEAKING_LEVEL', 2);
      set('MODE_PEAKING_HIGHLIGHT', 1);
      const b = wrong(want(3, 2, true)), adjusted = shown(THRESHOLDS[2], 3, 40);
      ok(!b.length && same(img1(), adjusted.words), `the brightness adjustment: ${b.join(', ') || 'the registers'}, IMG1 as by hand ${same(img1(), adjusted.words)}`);
      set('MODE_PEAKING_HIGHLIGHT', 0);
      // control: without the opt-in the frame is refused, and names the unit
      lab.assume('A-PEAK-1', false, [C]);
      const r = frame();
      lab.assume('A-PEAK-1', true, [C]);
      ok(typeof r === 'string' && /FEATURE_UNOBSERVED|PEAK/.test(r), `without A-PEAK-1 the frame is refused: ${typeof r === 'string' ? 'yes' : 'it composes'}`);
    }
    colours.length = 0;
    key(button);
    const back = frame();
    ok(colours.at(-1) === 0 && reg(PEAK1) === 0 && reg(IMG1AREA2) === area && reg(PEAKAREA1) === (reg(0x580) === 0 ? 0 - 46 & 0x1FFF : 0) << 16 && typeof back !== 'string' && same(img1(), chart),
      `colour ${colour}: the second press ends it: CapThr ${JSON.stringify(colours)}, PEAK1 ${h(reg(PEAK1))}, IMG1AREA2 ${h(reg(IMG1AREA2))}, PEAKAREA1 ${h(reg(PEAKAREA1))}, ${typeof back === 'string' ? back.slice(0, 200) : 'composes'}`);
    const off = underGui(before, chart, f, now, { back, white: colour === 2, overlap: !(MODEL === 'E146' && device === 'evf') });
    ok(off === null, `colour ${colour}: the whole frame, with the outline under the GUI, and after the second press: ${off}`);
  }
  ok(s.peak === null && s.lv.egpk === null, 'H-REQ has no peaking after the end');
  return { checks: t.checks, bad: t.bad };
}

export async function peakingFields() {
  const { MODEL, pl, s, lab, C, button, idle, key, set, frame, reg } = await open('evf');
  const t = tester(`${MODEL} peaking in two fields`), { ok } = t;
  set('MODE_FRAME_RATE_LIVEVIEW', 1);
  idle(800);
  const img1 = () => {
    frame();
    lab.vsc.set_view(C, 1);
    try { return lab.compose('evf', false, false).words; } finally { lab.vsc.set_view(C, 0x3F); }
  };
  const before = frame(), chart = img1(), area = reg(IMG1AREA2), x1 = reg(0x42C), ox = reg(0x420) >>> 16, oy = reg(0x424) >>> 16, vw = reg(0x420) & 0xFFFF;
  const W = x1 & 0xFFFF, H = area & 0xFFFF, X = x1 >>> 16, Y = area >>> 16, at = (k) => (2 * (Y - oy) + Math.floor(k / W)) * vw + X - ox + k % W;
  ok(typeof before !== 'string' && !(reg(0x720) & 1 << 24), `the live view in two fields: SYNC1 ${h(reg(0x720))}, ${typeof before === 'string' ? before.slice(0, 200) : 'composes'}`);
  const ys = Uint8Array.from({ length: 2 * W * H }, (_, k) => chart[at(k)]);
  key(button);
  const f = frame(), colour = COLOURS[3][1];
  const wrong = [[PEAKAREA1, peakX(X, reg(0x580)) << 16 | W - 4], [PEAKAREA1 + 4, Y + 2 << 16 | H - 4], [PEAKAREA1 + 8, Y + 2], [IMG1AREA2, Y - 2 << 16 | H + 2], [0x434, Y - 2], [PEAK1, 1], [peak(4), colour]]
    .filter(([o, x]) => reg(o) !== x).map(([o, x]) => `${h(o)} ${reg(o) === null ? 'unwritten' : h(reg(o))} not ${h(x)}`);
  ok(!wrong.length, `the unit's registers: ${wrong.join(', ')}`);
  ok(typeof f !== 'string', `the live view composes: ${typeof f === 'string' ? f.slice(0, 300) : 'yes'}`);
  const marks = outline(ys, W, 2 * H, reg(peak(2)), 2), words = Array.from(chart), now = img1();
  let n = 0;
  marks.forEach((m, k) => { if (m) { n++; words[at(k)] = word(colour); } });
  const over = underGui(before, chart, f, now, { overlap: MODEL !== 'E146' });
  ok(over === null, `the whole frame, with the outline under the GUI: ${over}`);
  ok(n > 1000 && same(now, words), `IMG1 with each field's outline as by hand: ${n} pixels marked, ${now.filter((x, k) => x !== words[k]).length} wrong`);
  ok(['A-PEAK-1', 'A-EVFFIELDS-1'].every((x) => pl.stand_ins_in_use().includes(x)), 'both opt-ins are in the list');
  key(button);
  ok(reg(PEAK1) === 0 && reg(IMG1AREA2) === area && same(img1(), chart), `the second press ends it: PEAK1 ${h(reg(PEAK1))}`);
  // back to Normal and to High once more, the live view on: E146 leaves the highlight's empty window at another y each time
  for (const v of [0, 1]) {
    set('MODE_FRAME_RATE_LIVEVIEW', v);
    idle(800);
    const g = frame();
    ok(typeof g !== 'string' && !!(reg(0x720) & 1 << 24) === !v, `Frame Rate ${v ? 'High' : 'Normal'} again: SYNC1 ${h(reg(0x720))}, ${typeof g === 'string' ? g.slice(0, 300) : 'composes'}`);
  }
  return { checks: t.checks, bad: t.bad };
}

export async function peakingHdmi() {
  const { MODEL, pl, s, lab, button, idle, key, set } = await open('tft', null, true);
  const t = tester(`${MODEL} peaking on HDMI`), { ok } = t, vsc = lab.sim.m.devices.vsc, m = vsc.ch[0].m;
  const reg = (off) => (vsc.dbg[vsc.mFlags(0) + off / 4] ? m[off / 4] : null), text = (x) => (x === null ? 'unwritten' : h(x));
  const compose = () => { s.scene_frame(); const c = lab.compose('hdmi', false, false); return { good: c.status === 'NONE' && c.errors.every((e) => e.name === 'PAL_UNWRITTEN'), words: c.words, why: `${c.status} ${JSON.stringify(c.errors.slice(0, 2))}` }; };
  const img1 = () => { s.scene_frame(); lab.vsc.set_view(0, 1); try { return lab.compose('hdmi', false, false).words; } finally { lab.vsc.set_view(0, 0x3F); } };
  pl.run_input({ type: 'hdmi', action: 'plug' });
  if (pl.error) throw pl.error;
  idle(2000);
  lab.vsc.set_assume(0, lab.vsc.assumed(0) | 1);                         // A15 on the output's channel, as test_hdmi.mjs
  const c0 = compose(), chart = img1(), area = reg(IMG1AREA2), x1 = reg(0x42C), view = [reg(0x420), reg(0x424)];
  const W = x1 & 0xFFFF, H = area & 0xFFFF, X = x1 >>> 16, Y = area >>> 16, vw = view[0] & 0xFFFF, at = (k) => (Y - (view[1] >>> 16) + Math.floor(k / W)) * vw + X - (view[0] >>> 16) + k % W;
  ok(c0.good && W >= 640 && ALL.every((o) => reg(o) === null), `the live view on channel 0 before the key: ${c0.why}, IMG1 ${W} x ${H}, PEAK1 ${text(reg(PEAK1))}`);
  const ys = Uint8Array.from({ length: W * H }, (_, k) => chart[at(k)]);
  const wrong = (level) => [[PEAKAREA1, peakX(X, reg(0x580)) << 16 | W - 4], [PEAKAREA1 + 4, Y + 2 << 16 | H - 4], [PEAKAREA1 + 8, Y + 2], [IMG1AREA2, Y - 2 << 16 | H + 2], [PEAK1, 1], [peak(2), HDMI_THRESHOLDS[level]], [peak(3), HDMI_THRESHOLDS[level] ^ 0x1FFFFF],
    [peak(4), COLOURS[3][1]], [peak(5), COLOURS[3][1]], [peak(9), 0], ...Object.entries({ ...FILTER, ...CURVE }).map(([n, x]) => [peak(+n), x])].filter(([o, x]) => reg(o) !== x).map(([o, x]) => `${h(o)} ${text(reg(o))} not ${h(x)}`);
  key(button);
  const on = compose(), bad = wrong(2), words = Array.from(chart), now = img1();
  let n = 0;
  outline(ys, W, H, HDMI_THRESHOLDS[2]).forEach((k, i) => { if (k) { n++; words[at(i)] = word(COLOURS[3][1]); } });
  ok(!bad.length && on.good, `the key: ${bad.join(', ') || 'the registers'}, ${on.why}`);
  const over = underGui(c0.words, chart, on.words, now);
  ok(over === null, `the whole frame, with the outline under the GUI: ${over}`);
  ok(n > 5000 && same(now, words), `IMG1 with its outline as by hand: ${n} pixels marked, ${now.filter((x, k) => x !== words[k]).length} wrong`);
  lab.assume('A-PEAK-1', false, [0]);
  const off = compose();
  lab.assume('A-PEAK-1', true, [0]);
  ok(!off.good, `without A-PEAK-1 channel 0's composite is refused: ${off.why}`);
  for (const level of [1, 2]) { set('MODE_PEAKING_LEVEL', level); s.scene_frame(); const b = wrong(level); ok(!b.length, `level ${level}: ${b.join(', ')}`); }
  set('MODE_HDMI_OUTPUT', 1);
  compose();
  ok(reg(PEAK1) === 0 && same(img1(), chart), `with MODE_HDMI_OUTPUT 1 channel 0 has none: PEAK1 ${text(reg(PEAK1))}`);
  set('MODE_HDMI_OUTPUT', 2);
  compose();
  ok(reg(PEAK1) === 1 && same(img1(), words), `and with 2 again it has: PEAK1 ${text(reg(PEAK1))}`);
  key(button);
  const back = compose();
  ok(back.good && reg(PEAK1) === 0 && reg(IMG1AREA2) === area && same(img1(), chart), `the second press ends it: PEAK1 ${text(reg(PEAK1))}, ${back.why}`);
  return { checks: t.checks, bad: t.bad };
}

// H-REQ as it was: the application's half alone
export async function peakingControl() {
  const { MODEL, s, colours, button, key, frame, reg } = await open('tft', 'peaking-unsent');
  const t = tester(`${MODEL} peaking, control`), { ok } = t;
  key(button);
  const f = frame();
  ok(colours.at(-1) === COLOURS[3][0] && s.peak_flag && reg(PEAK1) === null && typeof f !== 'string',
    `with H-REQ's request without the peaking the application has its colour ${JSON.stringify(colours)} and PEAK1 is never written: ${reg(PEAK1)}`);
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), all = !args.length, r = { checks: 0, bad: [] };
  const add = (x) => { r.checks += x.checks; r.bad.push(...x.bad); };
  if (all || args.includes('--units')) add(await peakingUnits());
  if (all || args.includes('--session')) add(await peakingSession('tft'));
  if (all || args.includes('--evf')) add(await peakingSession('evf'));
  if (all || args.includes('--fields')) add(await peakingFields());
  if (all || args.includes('--hdmi')) add(await peakingHdmi());
  if (all || args.includes('--control')) add(await peakingControl());
  console.log(`peaking: ${r.checks - r.bad.length}/${r.checks}`);
  r.bad.forEach((x) => console.log('  ', x));
  process.exit(r.bad.length ? 1 : 0);
}
