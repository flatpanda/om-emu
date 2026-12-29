// The VSC's highlight and shadow unit in the kind-1 compositor (src/dev/vsccompose.mjs HI; docs/hle-gaps/4.2.md 4.2.10):
//   hilightUnits     channel 2 programmed as the TFT's open leaves it (the window 64 x 32 at {40, 4}) with IMG1, 16 x 8
//                    pixels, over the background, and the unit's registers in their writers' forms, against the
//                    composite without them.
//                    Off (A-HILIGHT-1): HILIGHT1 written 0 with the seven other registers written leaves the composite
//                    word for word as it is, header ASSUMED bit 6, an ASSUMED note per register, HILIGHT_OFF counting
//                    it. Controls: without the opt-in, and with HILIGHT1 never written, each is FEATURE_UNOBSERVED
//                    On (A-HILIGHT-2): the pixels at or above the highlight's level and at or below the shadow's in the two
//                    colours, by hand, at three pairs of levels, each mode alone, a window over a part of the picture,
//                    an OSD plane's pixel over a marked one, the EVF's channel; blinking, over 12 frames. Controls:
//                    each register outside its writers' form, and the unit on without the opt-in, are FEATURE_UNOBSERVED
//   hilightSession   (the process's model, E143 by default; E146 and E147) the camera's own warning in a play session.
//                    The live view of a clipped test chart with 'Highlight & Shadow' on in an information view: INFO
//                    reaches the view, IMG1 is the chart with its pixels at 255 and 0 in HILIGHT3's and HILIGHT4's
//                    colours, steady, and the next INFO shows the chart again. Playback: INFO's detail view with a ramp
//                    of every Y over its picture shows it in the blink's one half and marked in the other, and each of
//                    INFO, PLAY back, MENU and MENU publishes a new frame. The levels follow settings 317 and 318
//                    Controls: without A-HILIGHT-2 the detail view is refused, and without A-HILIGHT-1 PLAY back's
//   hilightEvfSession  (the same models) the detail view on the EVF, marked by hand over a ramp across the panel's whole
//                    width in both halves of the blink, and PLAY back's frame
//   hilightEvfLiveSession  (the same models) the live view's warning on the EVF, with the finder's own information view set
//                    (MODE_F_INFO_PATTERN_CUSTOM1_HIGHLIGHT_SHADOW), in the finder's three styles: INFO reaches it, the
//                    window is the view's, IMG1 is the chart with its pixels at 255 and 0 in the two colours, and INFO again
//                    shows the chart. Controls: with the TFT's setting alone no INFO turns the unit on; without
//                    A-HILIGHT-2 the frame is refused
//   node emu/test/test_hilight.mjs [--units] [--session] [--evf] [--evf-live]       (OM_EMU_MODEL=E146, E147)

const HI = { HIAREA1: 0x48C, HIAREA2: 0x490, HIAREA3: 0x494, HIBC: 0x4CC, HILIGHT1: 0x5D0, HILIGHT2: 0x5D4, HILIGHT3: 0x5D8, HILIGHT4: 0x5DC };
const ALL = Object.values(HI).sort((a, b) => a - b), A_OFF = 64, A_ON = 128;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const h = (x) => '0x' + (x >>> 0).toString(16);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

export async function hilightUnits() {
  const t = tester('highlight unit'), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { MODEL_INFO } = await import('../src/fw/model.mjs');
  const IMG = 0xA0100000, OSD = 0xA0200000, BG = 0x00808010, CB = 0x40, CR = 0xC0, rom = (await import('../checks/lib/env.mjs')).loadImage();
  // the Y of IMG1's pixel (i, j): 16 values a row, both ends of the range and each side of the thresholds used below
  const YS = [0, 1, 4, 5, 6, 63, 64, 100, 128, 191, 192, 249, 250, 251, 254, 255];
  // the unit as playback's INFO leaves it (X, E143's TFT: 0x220, 0x0000fc00, 0x00d33289, 0x006ee54a, HIBC 0x1f), its
  // window this one's
  const RUN = { HIAREA1: 40 << 16 | 64, HIAREA2: 4 << 16 | 32, HIAREA3: 4, HIBC: 0x1F, HILIGHT1: 0x220, HILIGHT2: 0xFC00, HILIGHT3: 0x00D33289, HILIGHT4: 0x006EE54A };
  // OSD1 over the whole of IMG1, an opaque pixel of Y 255 at its first row's last place (which the
  // unit would mark if it looked at the planes above)
  const GUI = 0x1122FF, osd1 = { 0x060: 0x24, 0x39C: OSD >>> 4, 0x3B4: 8, 0x3CC: 8, 0x450: (40 + 4) << 16 | 16, 0x454: (4 + 2) << 16 | 8, 0x4D0: 0x10F, 0x534: 0, 0x62C: 0x100, 0x4400: 0x00808010, 0x4404: 0x1F000000 | GUI };
  const OSD1 = Object.keys(osd1).map(Number);
  const fresh = (regs = {}, assume = 0, C = 2, open = {}) => {
    const v = createMachine({ rom }).devices.vsc, CH = C * V.CHAN_STRIDE;
    v.dset(V.chanDbg(C, V.CH.LINE_NS), 1000);
    const reg = (off, value) => v.write(CH + off, value, 4, false);
    // the TFT open's A13 values (vsccompose.mjs FEATURES) and the registers the model reads
    for (const [off, value] of [[0x004, 0x1C0], [0x008, 1], [0x03C, 0x4000], [0x044, 0x4000], [0x428, C === 1 ? 0x29 : 8], [0x580, 0x2E], [0x584, 0x2E],
      [0x588, 0x2E], [0x58C, 0x2E], [0x590, 0x30], [0x594, 0x32], [0x598, 0x2E], [0x5A0, 0x100], [0x5A8, 0x100],
      [0x5AC, 0x100], [0x5B0, 0x100], [0x5B4, 0x100], [0x720, 1 << 24], [0x728, 100], [0x420, 40 << 16 | 64],
      [0x424, 4 << 16 | 32], [0x63C, BG], [0x61C, 8], [0x638, 0x111111], [0x4C0, 0], [0x40C, 0x111], [0x410, 0x11], [0x4E0, 0],
      [0x060, 0x20], [0x42C, (40 + 4) << 16 | 16], [0x430, (4 + 2) << 16 | 8], [0x390, IMG >>> 4], [0x3A8, 8], [0x3C0, 8],
      [0x400, 0], [0x620, 0x100], [0x4F0, 0], ...(open[0x4FC] ? [[0x4FC, 0]] : [])]) reg(off, open[off] ?? value);
    const img = new Uint8Array(128 * 8);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) { img[128 * j + 2 * i] = YS[i]; img[128 * j + 2 * i + 1] = i & 1 ? CR : CB; }
    v.bus.write(IMG, img);
    v.bus.write(OSD, Uint8Array.from({ length: 128 * 8 }, (_, i) => (i === 15 ? 1 : 0)));      // (OSD1's, where open turns it on)
    if (open[0x4400] !== undefined) for (const off of OSD1) reg(off, open[off]);
    for (const [n, x] of Object.entries(regs)) if (x !== null) reg(HI[n], x);
    v.dbg[V.chanDbg(C, V.CH.ASSUME)] = assume;
    const bell = (cmd) => { v.doorbell(0, cmd | C << 8, 4, false); return v.dget(V.D.LAST_RESULT); };
    // the composite of the next frame, its errors' and notes' offsets, header and pixels
    const compose = () => {
      bell(4); bell(2);
      const status = bell(3), hd = (i) => v.dget(V.D.HDR + 4 * i), errs = [], notes = [];
      for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12)]);
      for (let k = 0; k < v.dget(V.D.NOTE_TOTAL); k++) if (v.dget(V.D.NOTE_RING + 16 * k) === V.NOTE.ASSUMED) notes.push(v.dget(V.D.NOTE_RING + 16 * k + 8) & 0xFFFF);
      return { status, refused: errs.filter(([e]) => e === V.E.FEATURE_UNOBSERVED).map(([, o]) => o).sort((a, b) => a - b), errs: errs.length,
        notes: notes.sort((a, b) => a - b), assumed: hd(14), frame: hd(3), words: Array.from(v.out.subarray(0, hd(1) * hd(2))), off: v.dget(V.D.HILIGHT_OFF), on: v.dget(V.D.HILIGHT_ON) };
    };
    return { v, reg, compose };
  };
  const base = fresh().compose();
  ok(base.status === 0 && base.errs === 0 && base.words[0] === BG && YS.every((y, i) => base.words[2 * 64 + 4 + i] === (CR << 16 | CB << 8 | y)), `the composite without the unit: ${base.status}, ${base.errs} errors`);

  // off: HILIGHT1 written 0, the others as the end leaves them
  {
    const off = { ...RUN, HILIGHT1: 0 }, c = fresh(off, A_OFF).compose();
    ok(c.status === 0 && c.errs === 0 && same(c.words, base.words) && c.assumed === A_OFF && same(c.notes, ALL) && c.off === 1,
      `off with A-HILIGHT-1 is the composite without the unit: ${c.status}, ASSUMED ${h(c.assumed)}, notes ${c.notes.map(h)}, counted ${c.off}`);
    const n = fresh(off, 0).compose();
    ok(n.status === V.E.FEATURE_UNOBSERVED && same(n.refused, ALL) && n.off === 0, `off without the opt-in is refused at the eight: ${n.refused.map(h)}`);
    const u = fresh({ ...RUN, HILIGHT1: null }, A_OFF).compose();
    ok(u.status === V.E.FEATURE_UNOBSERVED && same(u.refused, ALL.filter((o) => o !== HI.HILIGHT1)) && u.off === 0, `HILIGHT1 never written is refused at the seven: ${u.refused.map(h)}`);
    const one = fresh({ ...RUN, HILIGHT1: 1 }, A_OFF).compose();
    ok(one.status === 0 && one.errs === 0 && same(one.words, base.words) && one.off === 1, `the layer's bit alone (what the rec view leaves) is off: ${one.status}, counted ${one.off}`);
    for (const x of [0x220, 0x110, 0x200, 0x20]) {
      const d = fresh({ ...RUN, HILIGHT1: x }, A_OFF).compose();
      ok(d.status === V.E.FEATURE_UNOBSERVED && same(d.refused, ALL) && d.off === 0, `HILIGHT1 ${h(x)} is not off: refused at the eight: ${d.refused.map(h)}`);
    }
  }
  // on (A-HILIGHT-2): by hand, IMG1's Y against the levels 192 + ([15:8] / 4) and [7:0] / 4
  const marked = (words, high, low, inside = () => true) => words.map((w, k) => {
    const x = k % 64 - 4, y = Math.floor(k / 64) - 2;
    if (x < 0 || x >= 16 || y < 0 || y >= 8 || !inside(x + 4, y + 2)) return w;
    return high !== null && YS[x] >= high ? RUN.HILIGHT3 : low !== null && YS[x] <= low ? RUN.HILIGHT4 : w;
  });
  const drawn = (what, regs, high, low, inside, C = 2, open = {}) => {
    const b = C === 2 ? base : fresh({}, 0, C, open).compose(), c = fresh({ ...RUN, HILIGHT1: 0x110, ...regs }, A_ON, C, open).compose(), want = marked(b.words, high, low, inside);
    ok(b.status === 0 && c.status === 0 && c.errs === 0 && same(c.words, want) && !same(want, b.words) && c.assumed === A_ON && same(c.notes, ALL) && c.on === 1 && c.off === 0,
      `${what}: ${c.status}, ${c.words.filter((w, k) => w !== want[k]).length} pixels wrong of ${want.filter((w, k) => w !== b.words[k]).length} marked, ASSUMED ${h(c.assumed)}, counted ${c.on}`);
  };
  drawn('both steady at 255 and 0 (the live view\'s 0x110)', {}, 255, 0);
  drawn('at 250 and 5', { HILIGHT2: 250 * 4 % 256 << 8 | 5 * 4 }, 250, 5);
  drawn('at the ends 192 and 63', { HILIGHT2: 63 * 4 }, 192, 63);
  drawn('the highlight alone', { HILIGHT1: 0x100 }, 255, null);
  drawn('the shadow alone', { HILIGHT1: 0x010 }, null, 0);
  drawn('a window over a part of the picture', { HILIGHT2: 63 * 4, HIAREA1: (40 + 6) << 16 | 12, HIAREA2: (4 + 3) << 16 | 4, HIAREA3: 7 }, 192, 63, (x, y) => x >= 6 && x < 18 && y >= 3 && y < 7);
  drawn('steady with no blink period', { HIBC: 0 }, 255, 0);
  // IMG1 at twice its height, the rows between two of the source's mixed from both: the level is the output row's Y, and
  // a marked row is not the source of the next one
  {
    const open = { 0x430: (4 + 2) << 16 | 14, 0x4F0: 0x10, 0x4FC: 0x1000 };
    const b = fresh({}, 0, 2, open).compose(), c = fresh({ ...RUN, HILIGHT1: 0x110, HILIGHT2: 63 * 4 }, A_ON, 2, open).compose();
    const want = b.words.map((w) => (w === BG ? w : (w & 0xFF) >= 192 ? RUN.HILIGHT3 : (w & 0xFF) <= 63 ? RUN.HILIGHT4 : w));
    ok(b.status === 0 && c.status === 0 && want.filter((w, k) => w !== b.words[k]).length === 14 * YS.filter((y) => y >= 192 || y <= 63).length && same(c.words, want),
      `twice the height: ${b.status} ${c.status}, ${c.words.filter((w, k) => w !== want[k]).length} pixels wrong of ${want.filter((w, k) => w !== b.words[k]).length} marked`);
  }
  {
    // under the GUI's planes: OSD1's opaque pixel stays its own, its transparent ones show the marks
    const c = fresh({ ...RUN, HILIGHT1: 0x110 }, A_ON, 2, osd1).compose(), at = 2 * 64 + 4, want = marked(base.words, 255, 0);
    want[at + 15] = GUI;
    ok(c.status === 0 && c.errs === 0 && c.on === 1 && same(c.words, want) && want[at + 64 + 15] === RUN.HILIGHT3,
      `under an OSD plane: ${c.status}, ${c.errs} errors, ${c.words.filter((w, k) => w !== want[k]).length} pixels wrong; ${[15, 79, 0].map((k) => h(c.words[at + k]))}`);
  }
  // the EVF's channel, its open the model's: E147's pairs 0x580..0x58c = 0 with a lead of 46 taken off the window's x (the
  // values its board accepts), a negative x in 13 bits here
  const lead = MODEL_INFO.vsc_features?.[0x580]?.[0] === 0 ? 46 : 0;
  const evf = lead ? { ...Object.fromEntries([0x580, 0x584, 0x588, 0x58C, 0x598].map((o) => [o, 0])), 0x428: 0x22 } : {};
  drawn(`on the EVF's channel 1, lead ${lead}`, { HILIGHT2: 63 * 4, HIAREA1: (40 + 6 - lead & 0x1FFF) << 16 | 12 }, 192, 63, (x) => x >= 6 && x < 18, 1, evf);
  {
    const c = fresh({ ...RUN, HILIGHT1: 0x110, HIAREA1: (40 - (46 - lead) & 0x1FFF) << 16 | 64 }, A_ON, 1, evf).compose();
    ok(c.status === V.E.FEATURE_UNOBSERVED && same(c.refused, ALL), `control: the window with the other open's lead is outside the screen: ${c.status}, ${c.refused.map(h)}`);
  }
  // blinking (playback's 0x220): the colours for HIBC frames of the channel's count, then not for HIBC frames, and the
  // blink's state the player asks for; one mode blinking beside a steady one
  {
    const u = fresh({ ...RUN, HIBC: 3 }, A_ON), seen = [], wrong = [];
    const v = fresh({ ...RUN, HILIGHT1: 0x120, HIBC: 3 }, A_ON);
    for (let k = 0; k < 12; k++) {
      const c = u.compose(), shown = Math.floor(c.frame / 3) % 2 === 0, d = v.compose(), dShown = Math.floor(d.frame / 3) % 2 === 0;
      seen.push(shown);
      if (c.status || d.status || !same(c.words, shown ? marked(base.words, 255, 0) : base.words) || u.v.hilightBlink(2) !== shown) wrong.push(k);
      if (!same(d.words, marked(base.words, 255, dShown ? 0 : null))) wrong.push(`${k} mixed`);
    }
    ok(!wrong.length && seen.filter(Boolean).length === 6 && seen.join().includes('true,true,true,false,false,false'), `the blink over 12 frames: wrong at ${wrong.join(' ') || 'none'}, shown ${seen.map(Number).join('')}`);
    const still = fresh({ ...RUN, HILIGHT1: 0x110 }, A_ON);
    still.compose();
    // (composed: before its first frame a channel blinks in no mode)
    const none = fresh(RUN, 0);
    none.compose();
    ok(none.v.ch[2].latched && still.v.hilightBlink(2) === null && none.v.hilightBlink(2) === null, 'nothing blinks in the steady modes, nor without the opt-in');
  }
  // layer 1 is IMG2, which is not on here: nothing is marked (its picture: test_recview.mjs --detail)
  {
    const c = fresh({ ...RUN, HILIGHT1: 0x111 }, A_ON).compose();
    ok(c.status === 0 && c.errs === 0 && same(c.words, base.words) && c.on === 1, `the layer 1 leaves IMG1 as it is: ${c.status}, ${c.words.filter((w, k) => w !== base.words[k]).length} pixels changed`);
  }
  // outside the writers' forms, one register at a time, and without the opt-in: refused at the eight
  for (const [n, x] of [['HILIGHT1', 0x112], ['HILIGHT1', 0x330], ['HILIGHT1', 0x130], ['HILIGHT1', 0x1110], ['HILIGHT2', 0x1FC00], ['HILIGHT2', 0xFD00], ['HILIGHT2', 0xFC02],
    ['HILIGHT3', 0x01D33289], ['HILIGHT4', 0x016EE54A], ['HIBC', 0], ['HIBC', 0x11F], ['HIAREA1', 40 << 16], ['HIAREA1', 40 << 16 | 65],
    ['HIAREA1', 39 << 16 | 64], ['HIAREA2', 4 << 16 | 33], ['HIAREA3', 5], ['HIAREA3', null], ['HILIGHT4', null]]) {
    const c = fresh({ ...RUN, [n]: x }, A_ON | A_OFF).compose(), want = x === null ? ALL.filter((o) => o !== HI[n]) : ALL;
    ok(c.status === V.E.FEATURE_UNOBSERVED && same(c.refused, want) && c.on === 0 && c.assumed === 0, `${n} ${x === null ? 'never written' : h(x)} is refused: ${c.status}, ${c.refused.map(h)}`);
  }
  const n = fresh(RUN, A_OFF).compose();
  ok(n.status === V.E.FEATURE_UNOBSERVED && same(n.refused, ALL), `on without A-HILIGHT-2 is refused at the eight: ${n.refused.map(h)}`);
  return { checks: t.checks, bad: t.bad };
}

// 'Highlight & Shadow' of the live view's first custom information view (MODE_RECINFO_PATTERN_CUSTOM1_HIGHLIGHT_SHADOW),
// by the bodies' own setting names; the two levels' settings MODE_HISTOGRAM_HIGHLIGHT_LEVEL and _SHADOW_LEVEL
const NAMES = ['MODE_RECINFO_PATTERN_CUSTOM1_HIGHLIGHT_SHADOW', 'MODE_HISTOGRAM_HIGHLIGHT_LEVEL', 'MODE_HISTOGRAM_SHADOW_LEVEL'];

export async function hilightSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} highlight warning`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device: 'tft' }, env);
  const TFT = 2;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, vsc = lab.sim.m.devices.vsc, m = vsc.ch[TFT].m, reg = (n) => m[HI[n] / 4];
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const gui = () => lab.state_names.get(lab.state());
    const key = (k, hold = 150, rest = 1000) => { s.key(k, 'down'); s.camapp.pump(); idle(hold); s.key(k, 'up'); s.camapp.pump(); idle(rest); return gui(); };
    const [warn, hiLevel, shLevel] = NAMES.map((n) => settingNames(MODEL).resolve(n).id ?? settingNames(MODEL).resolve(n));
    const set = (id, v) => { pl.run_input({ type: 'token', token: `SET:${id}=${v}` }); if (pl.error) throw pl.error; };
    // the whole frame's words, or the refusal; IMG1 alone (the lab's view mask)
    const frame = () => { try { return s.frame()[2]; } catch (e) { return e.message.slice(0, 160); } };
    const img = () => { lab.vsc.set_view(TFT, 1); const c = lab.compose('tft', false, false); lab.vsc.set_view(TFT, 0x3F); return c.words; };
    const mark = (words, high, low) => words.map((w) => ((w & 0xFF) >= high ? reg('HILIGHT3') : (w & 0xFF) <= low ? reg('HILIGHT4') : w));
    const count = (words, c) => words.reduce((n, w) => n + (w === c ? 1 : 0), 0);
    idle(1000);
    // the live view: a chart two stops over, so that its patches clip at both ends
    pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 60, iso: 200, aperture: 5.6 } });
    if (pl.error) throw pl.error;
    key('s1');
    set(warn, 1);
    frame();
    const chart = img();
    let n = 0;
    while (n < 6 && reg('HILIGHT1') === 0) { key('info'); frame(); n += 1; }
    const lv = frame(), lvImg = img(), hi = count(lvImg, reg('HILIGHT3')), lo = count(lvImg, reg('HILIGHT4'));
    ok(reg('HILIGHT1') === 0x110 && Array.isArray(lv) && same(lvImg, mark(chart, 255, 0)) && hi > 10000 && lo > 1000 && s.hilight_blink() === null && pl.stand_ins_in_use().includes('A-HILIGHT-2'),
      `the live view's warning after ${n} INFO: HILIGHT1 ${h(reg('HILIGHT1'))}, ${Array.isArray(lv) ? 'composes' : lv}, IMG1 as by hand ${same(lvImg, mark(chart, 255, 0))} (${hi} pixels ${h(reg('HILIGHT3'))}, ${lo} ${h(reg('HILIGHT4'))})`);
    key('info');
    const next = frame();
    ok(reg('HILIGHT1') === 0 && Array.isArray(next) && same(img(), chart), `INFO again: HILIGHT1 ${h(reg('HILIGHT1'))}, ${Array.isArray(next) ? 'composes' : next}, the chart without marks`);
    // playback, at levels of the settings
    set(hiLevel, 250); set(shLevel, 5);
    s.key('s1', 'down'); s.camapp.pump(); idle(600); key('s2', 700, 100); s.key('s1', 'up'); s.camapp.pump(); idle(2000);
    const shown = [];
    const publish = (what) => { const seq = pl.frame_seq; pl.publish_frame(); shown.push([what, pl.frame_seq - seq, pl.frame?.[3], pl.frame_error?.slice(0, 160) ?? null]); };
    publish('shooting');
    key('play'); publish('play');
    const detail = key('info'); publish('info');
    ok(detail === 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL' && reg('HILIGHT1') === 0x220 && reg('HILIGHT2') === (250 * 4 & 0xFF) << 8 | 5 * 4, `${detail}: HILIGHT1 ${h(reg('HILIGHT1'))}, HILIGHT2 ${h(reg('HILIGHT2'))} from the settings' 250 and 5, HIBC ${reg('HIBC')}`);
    // a ramp of every Y over the middle of IMG1's plane, in both halves of the blink
    const base = m[0x390 / 4] << 4 >>> 0, stride = (m[0x3A8 / 4] >>> 3) * 128, row = new Uint8Array(1024);
    for (let x = 0; x < 512; x++) { row[2 * x] = x >> 1; row[2 * x + 1] = 128; }
    for (let j = 200; j < 300; j++) vsc.bus.write(base + j * stride, row);
    const halves = {};
    for (let k = 0; k < 40 && !(halves.true && halves.false); k++) { frame(); halves[s.hilight_blink()] ??= [img(), vsc.ch[TFT].frames]; idle(50); }
    const raw = halves.false?.[0] ?? [], on = halves.true?.[0] ?? [], want = mark(raw, 250, 5);
    const ramp = on.slice(250 * 900, 250 * 900 + 512), wantRamp = Array.from({ length: 512 }, (_, x) => (x >> 1 >= 250 ? reg('HILIGHT3') : x >> 1 <= 5 ? reg('HILIGHT4') : 0x808000 | x >> 1));
    // the fill around the picture is the panel's black, Y 11, above the shadow's level
    ok(raw.length === 540000 && same(on, want) && same(ramp, wantRamp) && raw[599 * 900] === on[599 * 900], `the detail view in the blink's two halves: ${raw.length} and ${on.length} pixels, marked as by hand ${same(on, want)}, the ramp ${same(ramp, wantRamp)}; around the picture ${h(raw[599 * 900])}`);
    // the idle player publishes the blink's turns
    const f0 = new Set();
    for (let k = 0; k < 24; k++) { const mk = pl.marks(); s.idle_slice(lab.lab_time() + 50e6); pl.after_lab_time(mk); f0.add(pl.frame[3]); }
    ok(f0.size === 2, `1.2 s idle in the detail view publish ${f0.size} different frames`);
    lab.assume('A-HILIGHT-2', false, [TFT]);
    const off2 = frame();
    lab.assume('A-HILIGHT-2', true, [TFT]);
    ok(typeof off2 === 'string' && off2.includes('FEATURE_UNOBSERVED'), `without A-HILIGHT-2 the detail view is refused: ${Array.isArray(off2) ? 'composes' : off2}`);
    key('info'); publish('info off');
    key('info'); publish('info simple');
    key('play'); publish('play back');
    ok(reg('HILIGHT1') === 0 && reg('HIAREA1') !== 0 && gui() === 'SS_COMMON/ID_ST_CA_REQ_DISP', `PLAY back: ${gui()}, HILIGHT1 0 and the window still written (${h(reg('HIAREA1'))})`);
    lab.assume('A-HILIGHT-1', false, [TFT]);
    const off1 = frame();
    lab.assume('A-HILIGHT-1', true, [TFT]);
    ok(typeof off1 === 'string' && off1.includes('FEATURE_UNOBSERVED'), `without A-HILIGHT-1 the shooting screen is refused then: ${Array.isArray(off1) ? 'composes' : off1}`);
    key('menu'); publish('menu');
    key('menu'); publish('menu close');
    ok(shown.every(([, k, , e]) => k === 1 && e === null) && shown.every(([, , sha], k) => k === 0 || sha !== shown[k - 1][2]),
      `each step publishes a new frame: ${JSON.stringify(shown)}`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.message.slice(0, 600)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

// The detail view on the EVF (channel 1; E147's panel has its own size and window lead): INFO's frame, IMG1 marked by hand
// over a ramp of every Y across a row's whole width, in both halves of the blink, and PLAY back's frame
export async function hilightEvfSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} highlight warning, EVF`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device: 'evf' }, env);
  const EVF = 1;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, vsc = lab.sim.m.devices.vsc, m = vsc.ch[EVF].m, reg = (n) => m[HI[n] / 4];
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const key = (k, hold = 150, rest = 1000) => { s.key(k, 'down'); s.camapp.pump(); idle(hold); s.key(k, 'up'); s.camapp.pump(); idle(rest); };
    const frame = () => { try { const f = s.frame(); return `${f[0]}x${f[1]}`; } catch (e) { return e.message.slice(0, 200); } };
    const img = () => { lab.vsc.set_view(EVF, 1); const c = lab.compose('evf', false, false); lab.vsc.set_view(EVF, 0x3F); return c.words; };
    idle(1000);
    s.key('s1', 'down'); s.camapp.pump(); idle(600); key('s2', 700, 100); s.key('s1', 'up'); s.camapp.pump(); idle(2000);
    const size = frame(), [w, hgt] = size.split('x').map(Number);
    key('play'); key('info');
    const detail = frame();
    // the whole width of rows at the plane's middle, Y rising by one a pixel (so 255 and 0 lie at both edges' sides)
    const base = m[0x390 / 4] << 4 >>> 0, stride = (m[0x3A8 / 4] >>> 3) * 128, src = new Uint8Array(4096);
    for (let x = 0; x < 2048; x++) { src[2 * x] = x & 0xFF; src[2 * x + 1] = 128; }
    for (let j = hgt / 2 - 50; j < hgt / 2 + 50; j++) vsc.bus.write(base + j * stride, src);
    const halves = {};
    for (let k = 0; k < 40 && !(halves.true && halves.false); k++) { frame(); halves[s.hilight_blink()] ??= img(); idle(50); }
    const raw = halves.false ?? [], on = halves.true ?? [], hand = raw.map((x) => ((x & 0xFF) === 255 ? reg('HILIGHT3') : (x & 0xFF) === 0 ? reg('HILIGHT4') : x));
    const row = hand.slice(hgt / 2 * w, (hgt / 2 + 1) * w), n = (c) => row.filter((x) => x === c).length;
    ok(reg('HILIGHT1') === 0x220 && detail === size && raw.length === w * hgt && same(on, hand) && n(reg('HILIGHT3')) > 2 && n(reg('HILIGHT4')) > 2,
      `the detail view: ${detail} (want ${size}), HILIGHT1 ${h(reg('HILIGHT1'))}, HIAREA1 ${h(reg('HIAREA1'))} with ${h(m[0x580 / 4])} at 0x580; marked as by hand ${same(on, hand)}, a row's ${n(reg('HILIGHT3'))} and ${n(reg('HILIGHT4'))} pixels`);
    key('play');
    const back = frame();
    ok(reg('HILIGHT1') === 0 && back === size, `PLAY back: ${back}, HILIGHT1 ${h(reg('HILIGHT1'))}`);
  } catch (e) { t.bad.push(`${MODEL} EVF: ${e.message.slice(0, 600)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

// The finder's information views have settings of their own: NAMES' first is the TFT's
const EVF_NAME = 'MODE_F_INFO_PATTERN_CUSTOM1_HIGHLIGHT_SHADOW', STYLE = 'MODE_FINDER_STYLE_MENU';
export async function hilightEvfLiveSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} highlight warning, the EVF's live view`), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { lvArea } = await import('../src/lab/lvarea.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, nvram: 'off', device: 'evf' }, env);
  const EVF = 1;
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab, m = lab.sim.m.devices.vsc.ch[EVF].m, reg = (n) => m[HI[n] / 4];
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const info = () => { s.key('info', 'down'); s.camapp.pump(); idle(150); s.key('info', 'up'); s.camapp.pump(); idle(1000); };
    const id = (n) => settingNames(MODEL).resolve(n).id ?? settingNames(MODEL).resolve(n);
    const set = (n, v) => { pl.run_input({ type: 'token', token: `SET:${id(n)}=${v}` }); if (pl.error) throw pl.error; };
    const frame = () => { try { const f = s.frame(); return `${f[0]}x${f[1]}`; } catch (e) { return e.message.slice(0, 200); } };
    const img = () => { lab.vsc.set_view(EVF, 1); const c = lab.compose('evf', false, false); lab.vsc.set_view(EVF, 0x3F); return c.words; };
    const toWarn = () => { let n = 0; while (n < 4 && reg('HILIGHT1') === 0) { info(); frame(); n += 1; } return n; };
    idle(1000);
    pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true, mode: 'manual', shutter_s: 1 / 60, iso: 200, aperture: 5.6 } });
    if (pl.error) throw pl.error;
    s.key('s1', 'down'); s.camapp.pump(); idle(150); s.key('s1', 'up'); s.camapp.pump(); idle(1000);
    // styles 1 and 2 have the finder's own information settings, style 3 the monitor's
    for (const style of [1, 2, 3]) {
      const [own1, other] = style === 3 ? [NAMES[0], EVF_NAME] : [EVF_NAME, NAMES[0]];
      for (let k = 0; k < 8 && reg('HILIGHT1') !== 0; k++) { info(); frame(); }
      if (reg('HILIGHT1') !== 0) throw new Error(`style ${style}: 8 INFO and the highlight warning is still on, HILIGHT1 ${h(reg('HILIGHT1'))}`);
      set(STYLE, style); set(own1, 0); set(other, 1); idle(500);
      const none = toWarn();
      ok(none === 4 && reg('HILIGHT1') === 0, `style ${style}, control: ${other} turns nothing on here: HILIGHT1 ${h(reg('HILIGHT1'))} after ${none} INFO`);
      set(own1, 1); set(other, 0);
      const n = toWarn(), size = frame(), marked = img(), [w] = size.split('x').map(Number), area = lvArea(lab, 'evf');
      info();
      const back = frame(), plain = img(), hand = plain.map((x) => ((x & 0xFF) === 255 ? reg('HILIGHT3') : (x & 0xFF) === 0 ? reg('HILIGHT4') : x));
      const wrong = marked.length === hand.length ? marked.reduce((k, x, i) => k + (x !== hand[i] ? 1 : 0), 0) : -1, count = (c) => marked.reduce((k, x) => k + (x === c ? 1 : 0), 0);
      const own = ({ size: [aw], at: [x] }) => marked.every((v, i) => v !== reg('HILIGHT3') || (i % w >= x && i % w < x + aw));
      ok(size === back && plain.length > 0 && n >= 1 && n <= 4 && wrong === 0 && count(reg('HILIGHT3')) > 10000 && count(reg('HILIGHT4')) > 1000 && own(area) && reg('HILIGHT1') === 0,
        `style ${style}: ${size} after ${n} INFO, ${wrong} pixels not as by hand of ${count(reg('HILIGHT3'))} and ${count(reg('HILIGHT4'))} marked; then ${back}, HILIGHT1 ${h(reg('HILIGHT1'))}; the live view ${JSON.stringify([area.size, area.at])}`);
    }
    toWarn();
    lab.assume('A-HILIGHT-2', false, [EVF]);
    const off = frame();
    lab.assume('A-HILIGHT-2', true, [EVF]);
    ok(off.includes('FEATURE_UNOBSERVED') && !frame().includes('UNOBSERVED'), `without A-HILIGHT-2 the live view with the warning is refused: ${off}`);
  } catch (e) { t.bad.push(`${MODEL} EVF live: ${e.message.slice(0, 600)}`); }
  finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--session', '--evf', '--evf-live']);
  const only = process.argv.slice(2), runs = [['--units', 'the VSC\'s highlight unit', hilightUnits], ['--session', 'the highlight warning in play', hilightSession],
    ['--evf', 'the highlight warning on the EVF', hilightEvfSession], ['--evf-live', 'the highlight warning in the EVF\'s live view', hilightEvfLiveSession]];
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
