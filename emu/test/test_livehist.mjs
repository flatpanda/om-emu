// The live view's histogram where S-TRAACK answers for the camera application (src/lab/livehist.mjs;
// docs/hle-gaps/4.2.md 4.2.15):
//   livehistUnits    (firmware-free) the scale's factors are the two the firmware programs on E143 for its two areas
//                    (docs/om1-vsc-spec.md section 13, X), the bins' scale and clip by hand
//   livehistSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs each in a process of its own), control
//                    camapp 1, on the TFT, at INFO's histogram view: without a live view the driver's own bins and no
//                    other column; with S-SCENE's the struct the GUI reads back holds the bins counted here from the
//                    composite of IMG1 alone, over the picture and over an eighth of it in the middle, and each column
//                    of the box has their height (on E143 as the GUI's own layer holds it; on E146, E147 and E148 the
//                    box is blended over the picture and only that it was drawn is checked); a darker and a brighter scene
//                    at a fixed exposure move them, with no key pressed. Negative control: the mutant hist-unfilled
//                    (S-TRAACK's answer as it was) leaves the words the GUI's stack had, and the box solid, or empty
//                    where OSD_DRAW_CPU2's code draws it
//   livehistNative   (firmware, E143) the bins of control camapp 1 are the ones the firmware reads from the VSC's
//                    histogram unit under control camapp 3, for the same scene and for none
//   node emu/test/test_livehist.mjs [--units] [--session] [--native]      (OM_EMU_MODEL=a body for the session)
const J = JSON.stringify, BINS = 128, FULL = 64, OFF_BIN = 5;
// The box on the 720 x 480 screen, its frame's four lines outside: x, w the columns shown, top and bottom the rows.
// How a bin becomes columns (D for both, E122 0x50cf0e76 and E143 0x51015fe9; X for the places), wide the rectangle the
// drawing is given, from x - 1:
//   osd  OSD_DRAW_CPU2: column i holds bin i * 128 / wide, 49 * bin / 64 rows up from row 406
//   gui  the GUI itself: bin b from column 2 b + the carry of 7/100 a bin (266 * 100 / 128 = 207) up to the next
//        bin's, both taken in, 48 * bin / 64 rows and one more, or none
// The GUI of E129 and E132 is 640 wide on an output of 960: the same box from column 188, each column from the first
// output pixel at or past 1.5 times its x (the one before it still shows the column to the left)
const BOX = { x: 228, x640: 188, w: 264, top: 359, bottom: 406 }, WIDE = 266;
const STEP = Math.floor(WIDE * 100 / BINS), barAt = (b) => 2 * b + Math.floor(b * (STEP - 200) / 100);
const HEIGHTS = {
  osd: (bins, i) => Math.min(48, Math.floor(49 * bins[Math.floor(i * BINS / WIDE)] / FULL)),
  gui: (bins, i) => Math.max(...bins.map((v, b) => {
    const rows = Math.floor(48 * v / FULL);
    return i >= barAt(b) && i <= barAt(b + 1) && rows ? Math.min(48, rows + 1) : 0;
  })),
};
// These have the box on the first screen, elsewhere and blended over the picture (E143 at 4, 110, E148 at 4, 90), so its
// columns are not read from the composite: E143's are read from the GUI's own layer (planeColumns), the others' are not
const BLENDED = new Set(['E143', 'E146', 'E147', 'E148']);
// E143: the GUI's copy of its drawHistogram request and the layer's plane (test_hist.mjs has where they are read)
const DRAW_REQ = 0xA33EB558, OSD2_SADR = 0x3A0, OSD_STRIDE = 1664;
const WHITE = 0x8080FE, GREEN = 0x152B95;
// the bodies that start under a first screen the keys leave (the TGs' card and clock ones)
const CLOCK = ['up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok', 'up', 'ok'];
const START = { E145: ['menu', 's1'], E129: ['menu', 's1'], E132: CLOCK };

export async function livehistUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { histFactor, histBins, histCounts } = await import('../src/dev/vsccompose.mjs');
  ok(histFactor(1024, 800, 600) === 0x116 && histFactor(128, 100, 75) === 0x8BC, `E143's two factors: ${histFactor(1024, 800, 600)}, ${histFactor(128, 100, 75)}`);
  ok(histFactor(1024, 8, 8) === 2 * 8190, `at most twice 8190: ${histFactor(1024, 8, 8)}`);
  ok(J(histBins([0, 471, 472, 480000], 278, 64)) === J([0, 0, 1, 64]) && J(histBins([3, 9], null, 5)) === J([3, 5]) && J(histBins([3, 9], null, null)) === J([3, 9]),
    `the scale and the clip: ${J(histBins([0, 471, 472, 480000], 278, 64))}`);
  // four pixels of Y 0, 255, 16, 17 in a row of six, the area leaving the first and the last out
  const row = Uint8Array.of(99, 128, 0, 128, 255, 128, 16, 128, 17, 128, 99, 128), bus = { read: (a, b, o, n) => b.set(row.subarray(a, a + n), o) };
  const n = histCounts(bus, { w: 6, sh: 4096, sv: 4096, uv: 4096, base: 0, stride: 12 }, [1, 0, 4, 1], 0, 128);
  ok(n[0] === 1 && n[127] === 1 && n[8] === 2 && n.reduce((a, b) => a + b) === 4, `Y 0, 255, 16 and 17 in bins 0, 127, 8 and 8: ${J([...n].map((x, i) => [i, x]).filter(([, x]) => x))}`);
  return { checks, bad };
}

async function open(camapp, mutant) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard();
  const pl = new Player({ ...PLAYER_PARSER, device: 'tft', camapp, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: { open: () => card, save() {} } });
  pl.open_session();
  const s = pl.session, lab = s.lab;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const key = (id) => { for (const action of ['down', 'up']) { pl.run_input({ type: 'key', id, action }); idle(80); } idle(500); };
  const scene = (change) => { pl.run_input({ type: 'scene', change }); idle(1000); };
  const words = (a, n) => { const b = lab.sim.read(a, 4 * n), v = new DataView(b.buffer, b.byteOffset, b.length); return Array.from({ length: n }, (_, i) => v.getUint32(4 * i, true)); };
  return { pl, s, lab, idle, key, scene, words };
}

// the picture's bins as counted from the composite of IMG1 alone, in this file's own arithmetic
function counted({ s, lab }, D) {
  const c = D.DEVICE.tft.channel;
  s.scene_frame();
  lab.vsc.set_view(c, 1);
  const { header: { width: W, height: H }, words: px } = lab.compose('tft', false, false);
  lab.vsc.set_view(c, 0x3F);
  const { size: [w, h], at: [x, y] } = s.lv.geometry;
  const bins = (x0, y0, wide, high, sum) => {
    const n = new Array(BINS).fill(0), scale = Math.floor(sum * 65536 / (wide * high));
    for (let j = y0; j < y0 + high; j++) for (let i = x0; i < x0 + wide; i++) n[Math.floor((px[j * W + i] & 0xFF) / 2)] += 1;
    return n.map((v) => Math.min(FULL, Math.floor(v * scale / 65536)));
  };
  const sw = Math.floor(w / 8), sh = Math.floor(h / 8);
  return [bins(x, y, w, h, 1024), bins(Math.floor(W / 2) - Math.floor(sw / 2), Math.floor(H / 2) - Math.floor(sh / 2), sw, sh, 128)];
}
// the box's columns, [rows of white or green from the bottom, rows of green] each
function columns([W, , px]) {
  const [k, x0] = W === 960 ? [1.5, BOX.x640] : [W / 720, BOX.x], out = [];
  for (let x = x0; x < x0 + BOX.w; x++) {
    let n = 0, green = 0;
    for (let y = BOX.bottom; y >= BOX.top; y--) {
      const v = px[y * W + Math.ceil(x * k)] & 0xFFFFFF;
      if (v !== WHITE && v !== GREEN) break;
      n += 1;
      if (v === GREEN) green += 1;
    }
    out.push([n, green]);
  }
  return out;
}
// E143's box in the GUI's layer, where OSD_DRAW_CPU2 drew it: [the box's columns that are not the two series' heights
// and colours, [column, row from the bottom, value] of the first pixel that is not, and the pixels of its bars]
function planeColumns({ lab }, D, [main, second]) {
  const r = lab.sim.read(DRAW_REQ, 36), q = (o) => r[o] | r[o + 1] << 8, [x0, y0, w, h, n] = [4, 6, 8, 10, 24].map(q), limits = [q(26), q(28)];
  const base = (lab.sim.m.devices.vsc.ch[D.DEVICE.tft.channel].m[OSD2_SADR / 4] << 4) >>> 0, px = lab.sim.read(base + OSD_STRIDE * y0, OSD_STRIDE * h), wrong = [], above = new Set();
  let bars = 0;
  for (let x = 0; x < w; x++) {
    const b = Math.floor(x * n / w), top = Math.floor(second[b] * h / FULL), all = Math.max(top, Math.floor(main[b] * h / FULL)), c = r[b < limits[0] ? 31 : b < limits[1] ? 32 : 33];
    let first = null;
    for (let k = 0; k < h; k++) {
      const v = px[OSD_STRIDE * (h - 1 - k) + x0 + x];
      if (k >= all) above.add(v); else { bars += 1; if (v !== (k < top ? r[34] : c)) first ??= [x, k, v]; }
    }
    if (first) wrong.push(first);
  }
  if (above.size !== 1 || [31, 32, 33, 34].some((o) => above.has(r[o])) || w !== 256 || h !== 63 || n !== BINS) wrong.push(['above the bars', [...above], 'the box', w, h, n]);
  return { wrong, bars };
}
// the columns that are not the two series' heights. The first and the last bin's are left out: they have warning
// colours of their own in some views (E143 0x5101601a, 0x5101602f, D)
const wrongColumns = (cols, [main, second], how) => cols.map(([n, green], k) => {
  const i = k + 1, want = [Math.max(HEIGHTS[how](main, i), HEIGHTS[how](second, i)), HEIGHTS[how](second, i)];
  return i <= barAt(1) + 1 || i >= barAt(BINS - 1) || (n === want[0] && green === want[1]) ? null : [i, [n, green], want];
}).filter(Boolean);

export async function livehistSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  const D = await import('../src/lab/display.mjs'), { SHOOT_HIST } = await import('../src/lab/livehist.mjs');
  const how = SHOOT_HIST.osd ? 'osd' : 'gui', own = new Array(BINS).fill(0).map((_, i) => (i === OFF_BIN ? SHOOT_HIST.off ?? 0 : 0));
  for (const mutant of [undefined, 'hist-unfilled']) {
    const t = await open('1', mutant), { s, lab } = t, lh = s.camapp.livehist, who = `${MODEL}${mutant ? `, the mutant ${mutant}` : ''}`;
    try {
      // what the caller's struct holds before the transaction's answer and after it
      let got = null, before = null;
      const answer = lh.answer.bind(lh), cut = (w) => [w[0], w.slice(1, 1 + BINS), w.slice(1 + BINS)];
      lh.answer = (id, req) => {
        const at = id === SHOOT_HIST.event ? lab.sim.u32(req + 32) >>> 0 : 0;
        if (at) before = cut(t.words(at, 1 + 2 * BINS));
        const r = answer(id, req);
        if (at) got = cut(t.words(at, 1 + 2 * BINS));
        return r;
      };
      t.idle(3000);
      for (const k of START[MODEL] ?? []) t.key(k);
      // INFO's views in turn, up to the one that asks while it stands (BLENDED's first screen does)
      let asks = 0;
      for (let i = 0; i < 6 && !asks; i++) { if (i || !BLENDED.has(MODEL)) t.key('info'); got = null; t.scene({ ev: 12 + i / 100 }); asks = got ? 1 : 0; }
      ok(asks, `${who}: a view of INFO's asks for the histogram as it stands`);
      if (!asks) continue;
      const frame = () => s.frame('boundary');
      if (mutant) {
        const stack = got.slice(1).flat().filter((x) => x > FULL).length;
        ok(J(got) === J(before) && stack > BINS, `${who}: the struct keeps the words of the caller's stack: ${stack} are no bins, ${J(got[1].slice(0, 8).map((x) => x.toString(16)))}`);
        if (MODEL === 'E143') {
          const { wrong } = planeColumns(t, D, [own, own].map((x) => x.map(() => 0)));
          ok(!wrong.length && lh.unfilled > 0, `${who}: the box is empty, ${lh.unfilled} draws not made: ${J(wrong.slice(0, 5))}`);
        } else if (BLENDED.has(MODEL)) ok(lh.unfilled > 0, `${who}: ${lh.unfilled} draws not made`);
        else {
          const n = columns(frame()).filter(([k]) => k === 48).length;
          ok(n === (SHOOT_HIST.osd ? 0 : BOX.w) && (lh.unfilled > 0) === !!SHOOT_HIST.osd, `${who}: ${n} of the box's ${BOX.w} columns are solid, ${lh.unfilled} draws not made`);
        }
        continue;
      }
      // the box against two series, where this body's can be read
      const box = (series, f, what) => {
        if (MODEL === 'E143') {
          const { wrong, bars } = planeColumns(t, D, series);
          ok(!wrong.length && bars > 0, `${who}, ${what}: ${wrong.length} of the box's columns in the GUI's layer are not the bins' heights (${bars} pixels of bars): ${J(wrong.slice(0, 5))}`);
        } else if (!BLENDED.has(MODEL)) {
          const wrong = wrongColumns(columns(f), series, how);
          ok(!wrong.length, `${who}, ${what}: ${wrong.length} of the box's columns are not the bins' heights: ${J(wrong.slice(0, 5))}`);
        }
      };
      ok(got[0] === 1 && J(got.slice(1)) === J([own, own]), `${who}: without a live view the driver's own bins: ${J(got)}`);
      box([own, own], frame(), 'without a live view');
      const seen = [];
      for (const [name, change] of [['metered', { liveview: true, preset: 'window' }], ['dark', { mode: 'manual', shutter_s: 1 / 125, ev: 8 }], ['bright', { ev: 10 }]]) {
        t.scene(change);
        const want = counted(t, D), f = frame();
        ok(got[0] === 1 && J(got.slice(1)) === J(want), `${who}, ${name}: the struct holds the picture's bins: ${J(got.slice(1))}, counted ${J(want)}`);
        box(want, f, name);
        seen.push(J(want));
        notes.push(`${who}, ${name}: sums ${want.map((b) => b.reduce((a, x) => a + x))}, mean bin ${(want[0].reduce((a, x, i) => a + i * x, 0) / want[0].reduce((a, x) => a + x)).toFixed(1)}`);
      }
      ok(new Set(seen).size === 3, `${who}: the three scenes have bins of their own`);
      ok(lh.answers > 0 && (lh.drawn > 0) === !!SHOOT_HIST.osd && lh.unfilled === 0, `${who}: ${lh.answers} answers, ${lh.drawn} boxes by OSD_DRAW_CPU2's code, ${lh.unfilled} left out`);
      const used = t.pl.stand_ins_in_use();
      ok(used.includes('S-TRAACK') && used.includes('S-MODACK') && used.includes('S-SCENE'), `${who}: the stand-ins listed: ${J(used)}`);
    } catch (e) { ok(false, `${who}: ${e.stack.slice(0, 500)}`); }
    try { t.pl.close_session(); } catch { /* closed */ }
  }
  return { checks, bad, notes };
}

export async function livehistNative() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL !== 'E143') return { checks: 1, bad: [`${MODEL}: not E143`] };
  // the transaction's event as it is made (the struct in d1) and its return in getHistogramData
  const EVENT = 0x50AC0BE0, RETURN = 0x50ADA63E, seen = {};
  for (const camapp of ['1', '3']) {
    const t = await open(camapp);
    let out = 0, got = null;
    t.lab.observe(EVENT, (l, r) => { out = (r.d1 >>> 0) || out; }, 'obs-test-hist-event');
    t.lab.observe(RETURN, () => { if (out) got = t.words(out, 1 + 2 * BINS); }, 'obs-test-hist-return');
    t.idle(3000);
    const off = got;
    t.scene({ preset: 'chart', liveview: true }); t.idle(1000);
    seen[camapp] = [off, got];
    t.pl.close_session();
  }
  const sum = (x) => x?.slice(1, 1 + BINS).reduce((a, b) => a + b);
  ok(seen['1'][0] && J(seen['1'][0]) === J(seen['3'][0]) && sum(seen['1'][0]) === 64, `without a live view the same words: ${J(seen['1'][0])}, ${J(seen['3'][0])}`);
  ok(sum(seen['1'][1]) > 500 && J(seen['1'][1]) === J(seen['3'][1]), `with the scene the same words: ${J(seen['1'][1])}, ${J(seen['3'][1])}`);
  return { checks, bad };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.env.OM_EMU_CARD = 'off';
  const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
  let n = 0;
  for (const [flag, what, fn] of [['--units', 'the histogram\'s bins', livehistUnits], ['--session', 'the live view\'s histogram', livehistSession], ['--native', 'against the histogram unit', livehistNative]]) {
    if (flags.length ? !flags.includes(flag) : flag === '--native' && (process.env.OM_EMU_MODEL ?? 'E143') !== 'E143') continue;
    const r = await fn();
    console.log(`${what}: ${r.checks - r.bad.length}/${r.checks}`);
    if (process.argv.includes('-v')) (r.notes ?? []).forEach((x) => console.log('   note:', x));
    r.bad.forEach((x) => console.log('  ', x));
    n += r.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
