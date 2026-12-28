// The EVF's two-field scan, which EVF Frame Rate High (MODE_FRAME_RATE_LIVEVIEW 1) opens the panel in, in the kind-1
// compositor (A-EVFFIELDS-1, src/dev/vsccompose.mjs scanForm) and in play (docs/hle-gaps/4.2.md 4.2.14)
//   evfFieldsUnits    channel 1 with IMG1 scaled over the window, IMG2 as C3D's plane and OSD1 scaled in the middle, in
//                     the two-field form of the setters: word for word refs/display.mjs's reference, which scans the two
//                     fields one after the other, and the progressive scan of the same planes; the histogram's bins
//                     and IMG1's place (imgPlane) too. The registers a change between the scans leaves, in either.
//                     Controls: the reference with the fields swapped is another picture; without the opt-in
//                     FIELD_MODE and no bins; a second field with another first line, one without lines, and lines
//                     under a progressive SYNC1 are refused
//   evfFieldsSession  (the process's model: E143, E146, E147) two play sessions with the same steps, the setting at
//                     Normal and at High: on the EVF the shooting screen, the live view, the menu, the shot, playback
//                     and its histogram view, each compared word for word by picture plane and OSD plane; the live
//                     view's own fps mark, and E147's histogram counted a row lower, are the differences. Then the
//                     setting changed there and back: the progressive and the two-field scan show the pictures of the
//                     session that opened in each
//   node emu/test/test_evffields.mjs [--units] [--session]       (OM_EMU_MODEL=E146, E147)
import { reference, PLANES } from '../refs/display.mjs';
import { vscTables } from '../src/dev/vscregs.mjs';

const h = (x) => '0x' + (x >>> 0).toString(16), A_ARGB = 2, A_FIELDS = 1, FIELDS_BIT = 256;
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const tester = (tag) => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(`${tag}: ${what}`); }, get checks() { return checks; } };
};

export async function evfFieldsUnits() {
  const t = tester('two fields'), { ok } = t;
  const { createMachine } = await import('../src/machine.mjs');
  const V = await import('../src/dev/vsc.mjs');
  const { histMeasure, imgPlane } = await import('../src/dev/vsccompose.mjs');
  const rom = (await import('../checks/lib/env.mjs')).loadImage();
  const names = vscTables(rom).chan, at = new Map(names.map(([off, n]) => [n, off]));
  const C = 1, W = 64, H = 48, OY = 41, IMG1 = 0xA0100000, IMG2 = 0xA0200000, OSD1 = 0xA0300000;
  let seed = 7;
  const rnd = () => { seed = Math.imul(seed, 1103515245) + 12345 >>> 0; return seed >>> 16 & 0xFF; };
  const picture = new Uint8Array(256 * 64).map(rnd), drawing = new Uint8Array(256 * 32).map(rnd), index = new Uint8Array(128 * 32).map(() => rnd() & 15);
  const palette = Array.from({ length: 16 }, (_, i) => (i * 2 << 24 | rnd() << 16 | rnd() << 8 | rnd()) >>> 0);
  // AREA2 and AREA3 of a plane at row y with n rows, as the setters write them in a scan of the given fields
  const area = (two, y, n) => (two ? [(OY + y / 2) << 16 | n / 2, OY + y / 2] : [(OY + y) << 16 | n, null]);
  const fresh = ({ two = true, regs = {}, fieldsOn = true } = {}) => {
    const v = createMachine({ rom }).devices.vsc, bank = new Map(names.map(([, n]) => [n, null])), CH = C * V.CHAN_STRIDE;
    v.dset(V.chanDbg(C, V.CH.LINE_NS), 1000);
    const reg = (n, x) => { if (!at.has(n)) throw new Error(`no register ${n}`); v.write(CH + at.get(n), x, 4, false); bank.set(n, x >>> 0); };
    const all = { CTRL2: 0x1C0, CTRL3: 1, SRAM1: 0x4000, SRAM3: 0x4000, VIDEOAREA3: OY, IMG1HDLY: 0x2E, IMG2HDLY: 0x2E, IMG3HDLY: 0x2E, OSD1HDLY: 0x2E,
      OSD2HDLY: 0x30, OSD3HDLY: 0x32, MIXHDLY: 0x2E, IMG1LPF: 0x100, LPF3: 0x100, LPF4: 0x100, LPF5: 0x100, LPF6: 0x100,
      SYNC1: two ? 1 : 1 << 24, SYNC2: two ? 57 : 115, SYNC4: two ? 58 : 0, VIDEOAREA1: 48 << 16 | W, VIDEOAREA2: OY << 16 | (two ? H / 2 : H),
      BG: 0x00808010, MIXODR2: 8, OSDMIX: 0x111111, OSDRESO: 0, OSDCP2: 0, IMGDMASPOS: 0, OSDFMT1: 0x111, OSDFMT2: 0x11, DMAEN: 0x34,
      IMG1AREA1: 48 << 16 | W, IMG1DMASADR: IMG1 >>> 4, IMG1DMALD: 2 << 3, IMG1DMABN: 2 << 3, IMG1FMT: 0, IMG1PLANC: 0x100, IMG1RSZ1: 0x11, IMG1RSZ2: 0xD04, IMG1RSZ4: 0xE34,
      IMG2AREA1: (48 + 8) << 16 | 32, IMG2DMASADR: IMG2 >>> 4, IMG2DMALD: 2 << 3, IMG2DMABN: 2 << 3, IMG2FMT: 3, IMG2PLANC: 0x1100, IMG2RSZ1: 0, IMG2BC: two ? 0x11F : 0x10F,
      OSD1AREA1: (48 + 4) << 16 | 40, OSD1DMASADR: OSD1 >>> 4, OSD1DMALD: 1 << 3, OSD1DMABN: 1 << 3, OSD1PLANC: 0x100, OSD1RSZ1: 0x11, OSD1RSZ2: 0x800, OSD1RSZ4: 0x800, O1BC: two ? 0x11F : 0x10F };
    for (const [p, y, n] of [['IMG1', 0, H], ['IMG2', 6, 20], ['OSD1', 10, 26]]) {
      const [a2, a3] = area(two, y, n);
      all[`${p}AREA2`] = a2;
      if (a3 !== null) all[`${p}AREA3`] = a3;
    }
    for (const [n, x] of Object.entries({ ...all, ...regs })) if (x !== null) reg(n, x);
    palette.forEach((w, i) => v.write(CH + 0x4400 + 4 * i, w, 4, false));
    v.bus.write(IMG1, picture); v.bus.write(IMG2, drawing); v.bus.write(OSD1, index);
    v.dbg[V.chanDbg(C, V.CH.ASSUME)] = A_ARGB;
    v.dbg[V.chanDbg(C, V.CH.ASSUME2)] = fieldsOn ? A_FIELDS : 0;
    const bell = (cmd) => { v.doorbell(0, cmd | C << 8, 4, false); return v.dget(V.D.LAST_RESULT); };
    bell(4); bell(2);
    const compose = () => {
      const status = bell(3), hd = (i) => v.dget(V.D.HDR + 4 * i), errs = [];
      for (let k = 0; k < v.dget(V.D.ERR_TOTAL); k++) errs.push([v.dget(V.D.ERR_RING + 32 * k), v.dget(V.D.ERR_RING + 32 * k + 12) & 0xFFF]);
      return { status, errs, w: hd(1), h: hd(2), assumed: hd(14), counted: v.fieldsAssumed(), words: Array.from(v.out.subarray(0, W * H)) };
    };
    const pal = new Uint32Array(1536), written = new Uint8Array(1536);
    palette.forEach((w, i) => { pal[i] = w; written[i] = 1; });
    const ref = (swapped = false) => reference(C, bank, pal, written, (a, n) => { const b = new Uint8Array(n); v.bus.read(a, b, 0, n); return b; }, PLANES, null,
      ['A-IMGARGB-1', 'A-EVFFIELDS-1'], swapped);
    return { v, compose, ref, bell };
  };
  const p = fresh({ two: false }), pc = p.compose(), two = fresh(), tc = two.compose(), ref = two.ref();
  ok(pc.status === 0 && !pc.errs.length && same(pc.words, Array.from(p.ref()[2])) && !(pc.assumed & FIELDS_BIT) && pc.counted === 0, `progressive: ${pc.status}, ${JSON.stringify(pc.errs)}, the reference ${same(pc.words, Array.from(p.ref()[2]))}, ASSUMED ${h(pc.assumed)}`);
  ok(tc.status === 0 && !tc.errs.length && tc.w === W && tc.h === H && (tc.assumed & FIELDS_BIT) && tc.counted === 1, `two fields: ${tc.status}, ${JSON.stringify(tc.errs)}, ${tc.w}x${tc.h}, ASSUMED ${h(tc.assumed)}, counted ${tc.counted}`);
  ok(ref[1] === H && same(ref[3], ['IMG1', 'IMG2', 'OSD1']) && same(tc.words, Array.from(ref[2])), `against the reference's two fields: ${tc.words.filter((x, k) => x !== ref[2][k]).length} pixels off, it draws ${ref[3]}, skips ${[...ref[4]]}`);
  ok(same(tc.words, pc.words), `against the progressive scan: ${tc.words.filter((x, k) => x !== pc.words[k]).length} pixels off`);
  const swapped = two.ref(true)[2], off = tc.words.filter((x, k) => x !== swapped[k]).length;
  ok(off > W * H / 2, `control: the fields swapped give the same picture (${off} pixels off)`);
  // the next field's composite is the same picture
  two.bell(2);
  ok(same(two.compose().words, pc.words) && two.v.ch[C].field !== undefined, 'the composite in the other field');

  // SYNC4 with SYNC2's total under a progressive SYNC1, as a panel's period setter leaves it (0x501def57, D; the TFT at
  // 20 ms while a movie plays, X, docs/hle-gaps/4.8.md 4.8.57): the progressive picture, one field, every frame
  const same4 = fresh({ two: false, regs: { SYNC4: 115 } }), frames = [0, 1, 2].map(() => {
    const c = same4.compose(), r = [c.status, c.errs.length, same(c.words, pc.words), same4.v.ch[C].field, same4.v.ch[C].curLen, same4.v.moni3(C) >>> 16];
    same4.bell(2);
    return r;
  });
  ok(frames.every((r) => r.join() === '0,0,true,0,115,1'), `progressive with both totals the same: ${JSON.stringify(frames)}`);

  // what stays refused
  const refused = (what, code, offName, over, status = true) => {
    const r = fresh(over).compose();
    ok(r.errs.length >= 1 && r.errs[0][0] === V.E[code] && r.errs[0][1] === at.get(offName) && (!status || r.status === V.E[code]) && !same(r.words, pc.words), `${what}: ${code} at ${offName}: ${r.status}, ${JSON.stringify(r.errs)}`);
  };
  refused('without the opt-in', 'FIELD_MODE', 'SYNC1', { fieldsOn: false });
  refused('no second field', 'FIELD_MODE', 'SYNC1', { regs: { SYNC4: 0 } });
  refused('another second total under a progressive SYNC1', 'FIELD_MODE', 'SYNC1', { regs: { SYNC1: 1 << 24 } });
  refused('the second field\'s window on another line', 'FIELD_MODE', 'SYNC1', { regs: { VIDEOAREA3: OY + 1 } });
  refused('a plane\'s second field on another line', 'FIELD_MODE', 'OSD1AREA3', { regs: { OSD1AREA3: OY + 6 } }, false);
  refused('a plane past the window\'s end', 'WINDOW', 'OSD1AREA1', { regs: { OSD1AREA2: (OY + 5) << 16 | 20 } }, false);
  // the registers a change of the scan leaves (0x501e298b, X): nothing changes with the opt-in, refused without it
  const left = { CTRL2: 1, CTRL3: 8, VLFRM: 0x1110, IMG3AREA3: OY + 2, HIAREA1: 0, HIAREA2: 0, HIAREA3: 0, HIBC: 0x1F };
  for (const scan of [true, false]) {
    const what = scan ? 'two fields' : 'progressive', c = fresh({ two: scan, regs: scan ? left : { ...left, HIBC: 0xF, OSD1AREA3: OY + 5 } }).compose();
    ok(c.status === 0 && !c.errs.length && same(c.words, pc.words) && (c.assumed & FIELDS_BIT) && c.counted === 1, `${what} with a change's registers: ${c.status}, ${JSON.stringify(c.errs)}, ASSUMED ${h(c.assumed)}`);
  }
  // the empty highlight window a change leaves on E146, by its turn (0x501e8dc7.., 0x501e9070.., X)
  for (const [two, y2, y3] of [[true, 0x14, 0x14], [false, 0xFFFF, 0x14], [true, 0x8014, 0x8014]]) {
    const c = fresh({ two, regs: { ...left, HIBC: two ? 0x1F : 0xF, HIAREA2: y2 << 16, HIAREA3: y3 } }).compose();
    ok(c.status === 0 && !c.errs.length && same(c.words, pc.words) && c.counted === 1, `an empty highlight window at y ${h(y2)}, ${h(y3)}: ${c.status}, ${JSON.stringify(c.errs)}`);
  }
  refused('an empty highlight window without the opt-in', 'FEATURE_UNOBSERVED', 'HIAREA2', { two: false, fieldsOn: false, regs: { HIAREA2: 0x140000 } });
  refused('a highlight window left with a width', 'FEATURE_UNOBSERVED', 'HIAREA1', { regs: { HIAREA1: 48 << 16 | 8 } });
  refused('a change\'s registers without the opt-in', 'FEATURE_UNOBSERVED', 'CTRL2', { two: false, fieldsOn: false, regs: left });
  refused('VLFRM at another value', 'FEATURE_UNOBSERVED', 'VLFRM', { regs: { VLFRM: 0x111 } });
  refused('a highlight window left with an area', 'FEATURE_UNOBSERVED', 'HIAREA2', { regs: { HIAREA2: OY << 16 | 8 } });

  // the histogram's bins: 64 of IMG1's Y inside {4, 8, 48, 32}, as its set-up programs it in each scan
  const hist = (scan, more = {}) => ({ HIST1: 1, HIST2: (scan ? 0x101000 : 0x100000) | 1, HIST3: 0, HISTAREA1: (48 + 4) << 16 | 48, HISTAREA2: area(scan, 8, 32)[0], HISTAREA3: OY + (scan ? 4 : 8), ...more });
  const one = histMeasure(fresh({ two: false, regs: hist(false) }).v, C), both = histMeasure(fresh({ regs: hist(true) }).v, C);
  ok(one.kind === 'bins' && both.kind === 'bins' && same(Array.from(one.bins), Array.from(both.bins)) && both.bins.reduce((n, x) => n + x, 0) === 48 * 32, `the bins: ${one.kind} and ${both.kind}, the same ${same(Array.from(one.bins ?? []), Array.from(both.bins ?? []))}`);
  const none = histMeasure(fresh({ fieldsOn: false, regs: hist(true) }).v, C), wrong = histMeasure(fresh({ regs: hist(true, { HIST2: 0x100001 }) }).v, C);
  ok(none.kind === 'unknown' && wrong.kind === 'unknown', `no bins without the opt-in (${none.kind}) nor for a set-up without its two-field bit (${wrong.kind})`);
  // IMG1's place as the shooting histogram counts it (imgPlane, src/lab/livehist.mjs)
  const place = (over) => JSON.stringify(imgPlane(fresh(over).v, C)), whole = place({ two: false });
  ok(whole !== 'null' && JSON.parse(whole).h === H && place({}) === whole, `IMG1's place in two fields: ${place({})}, progressive ${whole}`);
  ok(place({ fieldsOn: false }) === 'null', 'IMG1\'s place in two fields without the opt-in: none');
  return { checks: t.checks, bad: t.bad };
}

// One session's pictures: the setting at value, the steps, then the setting to the other value and back. Each picture is
// the EVF's IMG planes (the view 0x07) and its OSD planes (0x38), or the refusal
async function pictures(value, steps, change) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { settingNames } = await import('../host/setnames.mjs');
  const { MODEL } = await import('../src/fw/model.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, debug_api: true, device: 'tft' }, env);
  const out = new Map(), names = settingNames(MODEL), found = names.resolve('MODE_FRAME_RATE_LIVEVIEW'), id = found.id ?? found;
  pl.open_session();
  try {
    const s = pl.session, lab = s.lab, EVF = 1, m = lab.sim.m.devices.vsc.ch[EVF].m, sync1 = vscTables(env.rom).chan.find(([, n]) => n === 'SYNC1')[0] / 4;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const send = (input) => { pl.run_input(input); if (pl.error) throw pl.error; };
    const key = (k, hold = 150, rest = 1000) => { s.key(k, 'down'); s.camapp.pump(); idle(hold); s.key(k, 'up'); s.camapp.pump(); idle(rest); };
    const set = (x) => { send({ type: 'token', token: `SET:${id}=${x}` }); idle(800); };
    const view = (mask) => { lab.vsc.set_view(EVF, mask); try { const c = lab.compose('evf', false, false); return { w: c.header.width, words: c.words, errors: c.errors.map((e) => e.name) }; } finally { lab.vsc.set_view(EVF, 0x3F); } };
    const shot = (what) => {
      let error = null;
      try { s.frame(); } catch (e) { error = e.message.slice(0, 300); }
      out.set(what, { error, img: view(0x07), osd: view(0x38), fields: !(m[sync1] & 1 << 24), state: lab.state_names.get(lab.state()), bins: lab.sim.m.devices.vsc.histMeasured(), hist: m[0x478 / 4], start: m[0x424 / 4] >>> 16, used: pl.stand_ins_in_use().includes('A-EVFFIELDS-1') });
    };
    const does = { idle, key, send };
    set(value);
    for (const [what, run] of steps) { run(does); shot(what); }
    if (change) { set(1 - value); shot('the other scan'); set(value); shot('back'); }
  } finally { try { pl.close_session(); } catch { /* the session stopped */ } }
  return out;
}

export async function evfFieldsSession() {
  const { MODEL } = await import('../src/fw/model.mjs');
  const t = tester(`${MODEL} EVF Frame Rate`), { ok } = t;
  const steps = [
    ['the live view', ({ idle, key, send }) => { send({ type: 'scene', change: { liveview: true, preset: 'chart' } }); key('s1'); send({ type: 'switch', id: 'eye', value: 1 }); idle(500); }],
    ['the menu', ({ key }) => key('menu')],
    ['the menu closed', ({ key }) => key('menu')],
    ['playback', ({ idle, key }) => { key('s2', 700, 1500); key('play'); idle(300); }],
    ['its next view', ({ key }) => key('info')],
    ['the shooting screen', ({ key }) => { key('play'); key('s1'); }],
  ];
  try {
    const normal = await pictures(0, steps, true), high = await pictures(1, steps, true);
    const off = (a, b) => (a.length !== b.length ? Infinity : a.reduce((n, x, k) => n + (x !== b[k] ? 1 : 0), 0));
    // the pixels of b that are not a's, as a box
    const box = (w, a, b) => { let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; b.forEach((x, k) => { if (x !== a[k]) { x0 = Math.min(x0, k % w); x1 = Math.max(x1, k % w); y0 = Math.min(y0, Math.floor(k / w)); y1 = Math.max(y1, Math.floor(k / w)); } }); return [x1 - x0 + 1, y1 - y0 + 1]; };
    for (const [what] of steps) {
      const a = normal.get(what), b = high.get(what), n = off(a.osd.words, b.osd.words), [bw, bh] = n ? box(a.osd.w, a.osd.words, b.osd.words) : [0, 0];
      // the firmware's mark of the setting ("fps" and an arrow): a small icon, only over the live view
      const mark = /live|closed|shooting/.test(what);
      // E147's histogram view counts from row 65 of the window, and the two-field set-up rounds an odd row up (33 lines
      // of a field, 0x501e139e..0x501e13b2, X), so its bins are of the picture one row lower: at most a few pixels of the
      // graph, and none where the two rows are alike (the chart)
      const graph = MODEL === 'E147' && what === 'its next view' && n < 200 && bw <= 128 && bh <= 80;
      ok(a.error === null && b.error === null && !a.fields && b.fields && !a.used && b.used, `${what}: Normal ${a.error ?? 'composes'}, High ${b.error ?? 'composes'}, two fields ${a.fields} ${b.fields}, A-EVFFIELDS-1 ${a.used} ${b.used}`);
      ok(a.img.words.length > 700000 && off(a.img.words, b.img.words) === 0, `${what}: the picture planes, ${off(a.img.words, b.img.words)} pixels off`);
      ok(mark ? bw < 120 && bh < 80 : graph || n === 0, `${what}: the OSD planes, ${n} pixels off in ${bw}x${bh}`);
    }
    // INFO went to the view with the histogram, whose bins the unit counted in either scan
    for (const [scan, x] of [['Normal', normal], ['High', high]]) {
      const p = x.get('playback'), d = x.get('its next view'), n = off(p.osd.words, d.osd.words);
      ok(p.state === 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE' && d.state === 'SS_PLAY_SINGLE/ID_ST_DISP_DETAIL' && n > 0 && d.bins > p.bins, `${scan}: INFO: ${p.state} to ${d.state}, ${n} pixels of the OSD planes, ${d.bins - p.bins} runs of the histogram unit`);
    }
    // its area's first row and height in the window, a field's lines counted twice
    const area = ({ hist, start, fields }) => [(hist >>> 16) - start, hist & 0xFFFF].map((v) => (fields ? 2 * v : v)), [ra, rb] = [normal, high].map((x) => area(x.get('its next view')));
    ok(ra[1] > 0 && rb[0] - ra[0] === (MODEL === 'E147' ? 1 : 0) && (MODEL !== 'E147' || ra[0] === 65) && rb[1] === ra[1], `the histogram's rows in the two scans, first and height: ${ra} and ${rb}`);
    const last = 'the shooting screen', [n1, n2, h1, h2] = [normal.get('the other scan'), normal.get('back'), high.get('the other scan'), high.get('back')];
    ok([n1, n2, h1, h2].every((x) => x.error === null) && n1.fields && !n2.fields && !h1.fields && h2.fields, `the setting changed: ${[n1, n2, h1, h2].map((x) => x.error ?? x.fields)}`);
    ok([n1, n2, h1, h2].every((x) => off(x.img.words, normal.get(last).img.words) === 0), `the picture through the changes: ${[n1, n2, h1, h2].map((x) => off(x.img.words, normal.get(last).img.words))} pixels off`);
    ok(off(n2.osd.words, h1.osd.words) === 0 && off(n1.osd.words, h2.osd.words) === 0 && off(n2.osd.words, normal.get(last).osd.words) === 0 && off(h2.osd.words, high.get(last).osd.words) === 0,
      `the OSD planes through them: ${off(n2.osd.words, h1.osd.words)}, ${off(n1.osd.words, h2.osd.words)}, ${off(n2.osd.words, normal.get(last).osd.words)}, ${off(h2.osd.words, high.get(last).osd.words)} pixels off`);
  } catch (e) { t.bad.push(`${MODEL}: ${e.stack.slice(0, 600)}`); }
  return { checks: t.checks, bad: t.bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  (await import('./testrun.mjs')).partNamed(process.argv.slice(2), ['--units', '--session']);
  const only = process.argv.slice(2), runs = [['--units', 'the EVF\'s two-field scan', evfFieldsUnits], ['--session', 'EVF Frame Rate High in play', evfFieldsSession]];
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
