// H-REQ's geometry: the live view's image where the application measures it (src/lab/lvarea.mjs, src/fw/facts.mjs
// liveArea; docs/hle-gaps/4.9.md 4.9.8):
//   lvAreaUnits    (firmware-free) the sensor's crop for each aspect ratio; the rule gives nothing for an image without
//                  the view getter and refuses one with two
//   lvAreaSession  (firmware) on the body of OM_EMU_MODEL (bin/test.mjs runs E143, E146 and E147, each in a process of
//                  its own): live view on both displays, INFO through all views, MENU, PLAY and back, on E143 also
//                  the aspect ratio changed in the super control panel: every step runs and every frame is composed;
//                  at each run of the VSC's histogram unit the area the firmware asked for (HISTAREA1/2, written by its
//                  own request) is inside IMG1 (IMG1AREA1/2) and is H-REQ's rectangle, or the spot in its middle, on each
//                  display. On each body also Image Aspect changed in the menu, 4:3 to 16:9 to 3:2, and written by a SET
//                  token under the running histogram before a shot: the image has the area the application's histogram
//                  starts on, from its first run (play.mjs hist_message); control: the mutant hist-unfollowed stops at
//                  the write (HIST_UNMODELLED). On E143 the same write and shot with the HDMI cable in, where the
//                  histogram runs on channel 0, and there each run's area against the request sent to it. Negative
//                  control: the mutant lv-scaled (the fixed layout LV_SCALED) stops, E143 and E146 at INFO on the EVF
//                  (HIST_UNMODELLED), E147 at the switch to the EVF (the same, IMG1 not shown: HIST_WHY.PLANE)
//   node emu/test/test_lvarea.mjs [--units] [--session]        (OM_EMU_MODEL=E143, E146 or E147 for the session)
const J = JSON.stringify;

export async function lvAreaUnits() {
  const bad = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { sensorCrop, tapsInside, pixelShape } = await import('../src/lab/lvarea.mjs');
  const { liveArea } = await import('../src/fw/facts.mjs');
  for (const [name, size, want] of [
    ['4:3', [800, 600], [[0, 0], [1440, 1080]]], ['4:3, 1:1 on E147', [1024, 768], [[0, 0], [1440, 1080]]],
    ['3:2', [900, 600], [[0, 60], [1440, 960]]], ['16:9', [900, 506], [[0, 134], [1440, 810]]],
    ['1:1', [600, 600], [[180, 0], [1080, 1080]]], ['3:4', [450, 600], [[314, 0], [810, 1080]]]]) {
    const got = sensorCrop(size);
    ok(J(got) === J(want), `the sensor's crop at ${name}: ${J(got)}, want ${J(want)}`);
  }
  // the last output pixel's second tap inside the source: 16:9 on the HDMI output, 4 / 3 exactly, takes two columns and a
  // row less; 810 to 900 (the EVF at style 3, rows of 16:9 and columns of 3:4) is no whole step and inside as it is
  for (const [at, src, dst, want] of [[[0, 134], [1440, 810], [1920, 1080], [[0, 134], [1438, 809]]], [[0, 60], [1440, 960], [1620, 1080], [[0, 60], [1440, 960]]],
    [[0, 0], [1440, 1080], [1440, 1080], [[0, 0], [1440, 1080]]], [[0, 134], [1440, 810], [900, 506], [[0, 134], [1440, 810]]],
    [[0, 134], [1440, 810], [1600, 900], [[0, 134], [1440, 810]]], [[314, 0], [810, 1080], [900, 1200], [[314, 0], [810, 1080]]]]) {
    const got = tapsInside(at, src, dst);
    ok(J(got) === J(want), `the source of ${dst} from ${src} at ${at}: ${J(got)}, want ${J(want)}`);
  }
  ok(liveArea(new Uint8Array(4096)) === undefined, 'no view getter: no rule');
  const view = [0xcf, 0xf0, 0xf8, 0xfe, 0x88, 0xf1, 0xe7, 0x47, 0x18, 0x83, 0x92, 0xdd, 0, 0, 0, 0, 0, 0, 0xa0, 0x00, 0xc8];
  const two = new Uint8Array(4096);
  two.set(view, 256); two.set(view, 1024);
  let refused = '';
  try { liveArea(two); } catch (e) { refused = e.message; }
  ok(/2 view getters/.test(refused), `two view getters are refused: ${J(refused)}`);
  // the older form: its opening counts only with the branch for the EVF, the device 8, in d0 or in d2
  const old = [0xcf, 0xf0, 0xf8, 0xfe, 0x90, 0xf1, 0xe7, 0xf1], evf = [0x08, 0xc9, 0x58, 0x98, 0xcd, 0, 0, 0, 0, 0xa0, 0x00, 0xc8, 0x4e, 0x3e, 0x22, 0x18, 0x80, 0x04, 0x98, 0xdd];
  for (const [what, cmp, want] of [['without the branch', null, null], ['cmp 8,d0', 0xa0, /1 view getters/], ['cmp 8,d2', 0xaa, /1 view getters/]]) {
    const img = new Uint8Array(4096);
    img.set(old, 256);
    if (cmp !== null) img.set([cmp, ...evf], 256 + 0x20);
    let got = null;
    try { got = liveArea(img) ?? null; } catch (e) { got = e.message; }
    ok(want === null ? got === null : want.test(got), `the older form, ${what}: ${J(got)}`);
  }
  // a pixel's shape from the view's size and shape (X: the TFTs', E145's, E129's, the older EVFs' and record 4's)
  for (const [view, ratio, want] of [[[900, 600], [3, 2], 1], [[1440, 480], [3, 2], 0.5], [[960, 480], [3, 2], 0.75], [[1024, 768], [4, 3], 1], [[1009, 673], [3, 2], 1], [[1596, 1080], [1596, 1080], 1]]) {
    ok(pixelShape(view, ratio) === want, `the pixel of ${view} shaped ${ratio}: ${pixelShape(view, ratio)}, want ${want}`);
  }
  return { checks, bad };
}

// one Player session through the steps; every histogram run's two rectangles are kept
async function run(mutant, steps, options = {}) {
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { SdCard } = await import('../src/lab/sdcard.mjs');
  const card = new SdCard(), holder = { open: () => card, save() {} };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, debug_api: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, x_mutant: mutant, ...options },
    { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000, card: holder });
  const r = { steps: [], runs: [] };
  try {
    pl.open_session();
    const s = pl.session, lab = s.lab;
    const { DEVICE } = await import('../src/lab/display.mjs');
    let now = 'start';
    // each end of a run (src/dev/vsc.mjs histEnd) on the channel c it ran on, before the unit reads its area
    const vsc = lab.sim.m.devices.vsc, end = vsc.histEnd;
    vsc.histEnd = function (c) {
      const m = this.ch[c].m, at = (n) => m[lab.vsc.offsets.get(n) / 4] >>> 0, rect = (a, b) => [a >>> 16, b >>> 16, a & 0xFFFF, b & 0xFFFF];
      const device = c === 0 ? 'hdmi' : Object.keys(DEVICE).find((d) => DEVICE[d].channel === c);
      const g = c === 0 ? s.hdmi_view?.sent ?? null : s.lv?.device === device ? s.lv.geometry : null;
      const origin = [m[0x420 / 4] >>> 16, m[0x424 / 4] >>> 16];
      r.runs.push({ step: now, index: r.steps.length, device, hist: rect(m[0x474 / 4] >>> 0, m[0x478 / 4] >>> 0), img: rect(at('IMG1AREA1'), at('IMG1AREA2')),
        want: g && [origin[0] + g.at[0], origin[1] + g.at[1], ...g.size] });
      return end.call(this, c);
    };
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const press = (id) => { pl.run_input({ type: 'key', id, action: 'down' }); idle(60); pl.run_input({ type: 'key', id, action: 'up' }); idle(400); };
    const act = { wait: (ms) => idle(+ms), eye: (v) => { pl.run_input({ type: 'switch', id: 'eye', value: +v }); idle(500); },
      lv: () => { pl.run_input({ type: 'scene', change: { preset: 'chart', liveview: true } }); idle(300); },
      set: (v) => { pl.run_input({ type: 'token', token: `SET:${v}` }); idle(100); },
      dial: (n) => { pl.run_input({ type: 'dial', id: 'main', detents: +n }); idle(300); }, key: press,
      sub: (n) => { for (let i = 0; i < +n; i++) { pl.run_input({ type: 'dial', id: 'sub', detents: 1 }); idle(300); } },
      plug: () => { pl.run_input({ type: 'hdmi', action: 'plug' }); idle(2000); },
      shot: () => { for (const [id, action, ms] of [['s1', 'down', 600], ['s2', 'down', 700], ['s2', 'up', 0], ['s1', 'up', 2000]]) { pl.run_input({ type: 'key', id, action }); idle(ms); } } };
    for (const t of steps) {
      const [k, v] = t.split(':');
      now = t;
      try {
        (act[k] ?? ((x) => press(k, x)))(v);
        const f = s.frame('boundary');
        r.steps.push({ name: t, device: s.device, size: [f[0], f[1]], area: s.lv && { size: s.lv.geometry.size, at: s.lv.geometry.at },
          ...(s.hdmi_view?.sent ? { hdmi: s.hdmi_view.sent.size, files: s.storage.files.length } : { files: s.storage.files.length }) });
      } catch (e) { r.steps.push({ name: t, device: s.device, error: e.message.slice(0, 6000) }); break; }
    }
  } catch (e) { r.error = e.stack.slice(0, 900); }
  try { pl.close_session(); } catch { /* closed */ }
  return r;
}

const CYCLE = ['info', 'info', 'info', 'info', 'info', 'info'], AROUND = ['menu', 'menu', 'play', 'play'];
// the areas (X, 4:3, the finder style 2 as the settings start): the EVF of E147 is 1024 x 768, the others' 1600 x 1200
const WANT = { E143: { size: [1440, 1080], at: [80, 4] }, E146: { size: [1440, 1080], at: [80, 4] }, E147: { size: [1024, 768], at: [0, 0] } };

export async function lvAreaSession() {
  const bad = [], notes = [];
  let checks = 0;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(what); };
  const { MODEL } = await import('../src/fw/model.mjs');
  if (!WANT[MODEL]) return { checks: 1, bad: [`${MODEL}: run with OM_EMU_MODEL=E143, E146 or E147`], notes };
  const inside = ([x, y, w, h], [X, Y, W, H]) => x >= X && y >= Y && x + w <= X + W && y + h <= Y + H;
  // every run of the unit on the device inside IMG1; its area H-REQ's rectangle, or the spot's in its middle (an eighth
  // of each side); both seen. After the live view's start one run may end with no request on its display (the TFT's, as
  // the eye switches away or back)
  const middle = ({ hist, want }) => [0, 1].every((k) => Math.abs(hist[k] - want[k] - (want[k + 2] - hist[k + 2]) / 2) <= 1);
  const areas = (r, device, only = () => true) => {
    const lv = r.steps.findIndex((t) => t.name === 'lv'), all = r.runs.filter((x) => x.device === device && x.index > lv && only(x)), lost = all.filter((x) => !x.want).length;
    const runs = r.runs.filter((x) => x.device === device && x.want && only(x)), out = runs.filter((x) => !inside(x.hist, x.img));
    const full = runs.filter((x) => J(x.hist) === J(x.want)), spot = runs.filter((x) => J(x.hist.slice(2)) === J(x.want.slice(2).map((v) => v >> 3)) && middle(x));
    ok(!out.length && lost <= 1 && full.length > 0 && spot.length > 0 && full.length + spot.length === runs.length,
      `${MODEL}, ${device}: ${runs.length} histogram runs, all inside IMG1, ${full.length} of H-REQ's rectangle and ${spot.length} of the spot, ${lost} more with no request to compare; outside ${J(out[0] ?? null)}, neither ${J(runs.find((x) => !full.includes(x) && !spot.includes(x)) ?? null)}`);
  };
  const r = await run(undefined, ['wait:1500', 'lv', ...CYCLE, 'eye:1', ...CYCLE, ...AROUND, 'eye:0', 'info', 'info', 'info', ...AROUND]);
  const errs = r.steps.filter((t) => t.error);
  ok(!r.error && !errs.length && r.steps.length === 27, `${MODEL}: every step runs and composes a frame (${r.steps.length}): ${r.error ?? J(errs)}`);
  const at = (n, i = 0) => r.steps.filter((t) => t.name === n)[i] ?? {};
  ok(J(at('lv').area) === J({ size: [800, 600], at: [50, 0] }), `${MODEL}: the TFT's area: ${J(at('lv').area)}`);
  ok(J(at('eye:1').area) === J(WANT[MODEL]), `${MODEL}: the EVF's area: ${J(at('eye:1').area)}, want ${J(WANT[MODEL])}`);
  for (const d of ['tft', 'evf']) areas(r, d);
  areas(r, 'tft', (x) => x.index > r.steps.findIndex((t) => t.name === 'eye:0'));
  // Image Aspect in the menu: the application starts its histogram on the new area within the step that closes the menu
  const WALK = ['wait:1500', 'lv', 'menu', 'sub:6', 'down', 'down', 'down', 'ok', 'down', 'ok', 'menu', 'wait:500'];
  const w = await run(undefined, [...WALK, 'menu', 'ok', 'down', 'ok', 'menu', 'wait:500', 'info', 'info', 'info']), ws = w.steps.filter((t) => t.name === 'wait:500').map((t) => t.area);
  ok(!w.error && !w.steps.some((t) => t.error) && J(ws) === J([{ size: [900, 506], at: [0, 47] }, { size: [900, 600], at: [0, 0] }]),
    `${MODEL}: 16:9 and then 3:2 set in the menu: ${w.error ?? J([w.steps.filter((t) => t.error), ws])}`);
  areas(w, 'tft');
  const wc = (await run('hist-unfollowed', ['wait:1500', 'lv', 'set:269=4', 'wait:500'])).steps.at(-1);
  ok(/HIST_UNMODELLED.* args 0x7 /.test(wc?.error ?? ''), `${MODEL}, the mutant hist-unfollowed stops at the write under the running histogram: ${J(wc)}`);
  // written under the running histogram, then a shot: the application starts its histogram again on the old area first
  const h = await run(undefined, ['wait:1500', 'lv', 'set:269=4', 'wait:500', 'shot', 'set:269=3', 'wait:500', 'shot']), hs = h.steps.map((t) => t.area?.size);
  ok(!h.error && !h.steps.some((t) => t.error) && J([hs[3], hs[4], hs[6], hs[7]]) === J([[800, 600], [600, 600], [600, 600], [900, 506]]) && h.steps.at(-1).files === 2,
    `${MODEL}: 1:1 and then 16:9 written before a shot: ${h.error ?? J(h.steps)}`);
  areas(h, 'tft');
  if (MODEL === 'E143') {
    const c = await run(undefined, ['wait:1500', 'lv', 'plug', 'set:269=4', 'wait:500', 'shot'], { hdmi: 'on' }), cs = c.steps.map((t) => t.hdmi);
    ok(!c.error && !c.steps.some((t) => t.error) && J([cs[2], cs[4], cs[5]]) === J([[1440, 1080], [1440, 1080], [1080, 1080]]), `${MODEL}, the cable in: 1:1 written before a shot: ${c.error ?? J(c.steps)}`);
    areas(c, 'hdmi');
    // the super control panel's 4:3 to 16:9: IMG1 follows at once, the application's next request too (0x50bb6092)
    const p = await run(undefined, ['wait:1500', 'lv', 'key:ok', 'wait:500', 'key:down', 'key:down', 'key:down', 'key:up', 'key:right', 'key:right', 'dial:1', 'key:s1', 'wait:500', ...CYCLE]);
    const pe = p.steps.filter((t) => t.error), last = p.steps.at(-1);
    ok(!p.error && !pe.length && J(last?.area) === J({ size: [900, 506], at: [0, 47] }), `${MODEL}: 16:9 set in the super control panel: ${p.error ?? J([pe, last])}`);
    areas(p, 'tft', (x) => x.step === 'info');
    // the setting written with the histogram shown (a session's SET token, no camera control): the image keeps the area
    // the application measures, and takes the new one when INFO leaves the histogram's view
    const q = await run(undefined, ['wait:1500', 'lv', 'set:269=3', 'wait:300', 'info', 'wait:300', ...CYCLE]), qa = q.steps.map((t) => t.area?.size[0]);
    ok(!q.error && !q.steps.some((t) => t.error) && qa[3] === 800 && qa[5] === 900, `${MODEL}: 16:9 written under the running histogram: ${q.error ?? J(q.steps.filter((t, i) => t.error || [3, 5].includes(i)))}`);
    notes.push(`${MODEL}, 16:9: ${J(p.steps.map((t) => [t.name, t.area]))}`);
  }
  const m = await run('lv-scaled', ['wait:1500', 'lv', 'eye:1', ...CYCLE]), end = m.steps.at(-1) ?? {};
  ok(!m.error && (MODEL === 'E147' ? end.name === 'eye:1' && /HIST_UNMODELLED.* args 0x5 /.test(end.error ?? '') : end.name === 'info' && /HIST_UNMODELLED/.test(end.error ?? '')),
    `${MODEL}, the mutant lv-scaled stops on the EVF: ${m.error ?? J(end)}`);
  notes.push(`${MODEL}: ${r.runs.length} histogram runs, ${J(r.steps.map((t) => [t.name, t.device, t.size]))}; the mutant: ${end.name}: ${(end.error ?? '').slice(0, 200)}`);
  return { checks, bad, notes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2), all = !argv.includes('--units') && !argv.includes('--session');
  let n = 0;
  if (all || argv.includes('--units')) {
    const u = await lvAreaUnits();
    console.log(`the live view's area, units: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  if (all || argv.includes('--session')) {
    const s = await lvAreaSession();
    console.log(`the live view's area on both displays: ${s.checks - s.bad.length}/${s.checks}`);
    s.notes.forEach((x) => console.log('   note:', x));
    s.bad.forEach((x) => console.log('  ', x));
    n += s.bad.length;
  }
  process.exitCode = n ? 1 : 0;
}
