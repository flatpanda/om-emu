// Live ND in the live view, LV Simulation (src/lab/ndlive.mjs, src/fw/facts-livend.mjs, src/lab/scene.mjs meanFrame;
// A-NDLV-1, docs/hle-gaps/4.2.md 4.2.20). The scene is the preset chart moved sideways at 0.5 m/s: its squares of 0.1 m
// pass every point in twelve frames of 1/30 s, whose mean is one grey, where one frame has its black and white
//   ndLiveUnits    (firmware-free) which frames a picture is made of (framesOf); the mean of one frame that frame, of the
//                  twelve one grey, the level of the squares' mean light; the same bytes with the last picture's sums kept
//                  and without; a frame smeared over its own 1/30 s at most; and no answer of the rule in made-up bytes
//   ndLiveRules    (the blocks of E143, E146 and E147) facts-livend.mjs liveNdView, with controls on changed copies;
//                  none on E134, E139, E144 and E148, whose code asks in another form
//   ndLiveSession  mode S, Live ND at ND8, the shot's frames at 1/20 s: EXP's count is the shot's whole time in frames of
//                  1/30 s; the live view, in the bank and on the display, loses the squares within that many frames and
//                  has them again with LV Simulation off, with Live ND off, and in mode P, where the setting is on and
//                  the firmware's property is 0; the stand-in by name. A scene that stands still keeps its picture
//   ndLiveControl  the mutant nd-lvsharp (the firmware is not asked): the squares stay
//   node emu/test/test_ndlive.mjs [units|rules|session|control]       (OM_EMU_MODEL=E146 or E147)
import { fileURLToPath } from 'node:url';
import { MODEL } from '../src/fw/model.mjs';
import { liveNdView } from '../src/fw/facts-livend.mjs';
import { bytesAt } from '../src/fw/facts-scan.mjs';
import { framesOf, MOST } from '../src/lab/ndlive.mjs';
import * as SC from '../src/lab/scene.mjs';
import { settingNames } from '../host/setnames.mjs';
import { open } from './test_takeproxy.mjs';
import { notRun } from './testrun.mjs';

const SPEED = 0.5, PERIOD = 1 / 30, ND8 = 3, STEP_MS = 67, LABEL = 'A-NDLV-1';
const tester = () => { const t = { checks: 0, bad: [], ok: (cond, what) => { t.checks++; if (!cond) t.bad.push(what); } }; return t; };
const thrown = (f) => { try { f(); return ''; } catch (e) { return e.message; } };
// The spread (standard deviation) and the mean of the brightness along the frame's middle row, which crosses the squares
const spread = (list) => { const m = list.reduce((a, v) => a + v, 0) / list.length; return { mean: m, sd: Math.sqrt(list.reduce((a, v) => a + (v - m) ** 2, 0) / list.length) }; };
const middle = ([w, h, rows]) => spread(Array.from({ length: w }, (_, x) => rows[h >> 1][2 * x]));

export function ndLiveUnits() {
  const t = tester(), { ok } = t;
  ok(framesOf(100, 5, 0).join() === '100,99,98,97,96', `five frames: ${framesOf(100, 5, 0)}`);
  ok(framesOf(100, 5, 98).join() === '100,99,98' && framesOf(100, 5, 100).join() === '100', `none before the first: ${framesOf(100, 5, 98)}; ${framesOf(100, 5, 100)}`);
  ok(framesOf(100, 1, 0).join() === '100' && framesOf(100, 0, 0).join() === '100', 'one frame, and none asked for: the last');
  ok(framesOf(1000, MOST, 0).length === MOST && framesOf(1000, MOST, 0).at(-1) === 1000 - MOST + 1, 'as many as the lab takes: each of them');
  const many = framesOf(4001, 960, 0), next = framesOf(4015, 960, 0);
  ok(many.length === MOST && many.every((k) => k % 15 === 0) && many[0] === 3990 && many[0] - many.at(-1) === 945 && next.filter((k) => !many.includes(k)).length === 1, `960 frames: ${many.length} of them, 15 apart, one new after 15 frames: ${many.slice(0, 3)} .. ${many.at(-1)}; ${next[0]}`);

  let sc = SC.defaultScene();
  sc = SC.applySceneChange(SC.applySceneChange(sc, { preset: 'chart' }), { layer: { index: 0, speed: SPEED } });
  sc = { ...sc, lens: { ...sc.lens, focus_m: 3 }, exposure: { ...sc.exposure, camera: { shutter_s: 1 / 125, aperture: 5.6, iso: 200 } } };
  const size = [320, 240], twelve = framesOf(60, 12, 0), bytes = (p) => Buffer.concat(p[2].map((r) => Buffer.from(r)));
  const shown = (numbers, kept = null, scene = sc) => SC.meanFrame(kept, scene, ...size, numbers, PERIOD, 7);
  const one = shown([60]).picture, plain = SC.renderFrame(sc, ...size, 60 * PERIOD, 7);
  const apart = (a, b) => { const d = Array(4).fill(0); a.forEach((v, i) => d[Math.min(3, Math.abs(v - b[i]))]++); return d; }, still = { ...sc, exposure: { ...sc.exposure, noise: 'off' } };
  // (the sums are whole numbers of 16 bits, so a site's light can fall to the next level of the noise's table)
  const clean = apart(bytes(shown([60], null, still).picture), bytes(SC.renderFrame(still, ...size, 60 * PERIOD, 7))), noisy = apart(bytes(one), bytes(plain));
  ok(clean[2] + clean[3] === 0 && noisy[3] === 0 && noisy[2] < noisy[0] / 1000 && middle(one).sd > 40, `the mean of one frame is the frame: ${clean} bytes 0, 1, 2 and more off without noise, ${noisy} with it, spread ${middle(one).sd.toFixed(1)}`);
  // (the squares' light, 0.9 and 0.05 in equal parts, each held to the sensor's range, through the scene's curve)
  const g = SC.exposureOf(sc).exposure, grey = middle(shown(twelve).picture), want = 255 * ((Math.min(0.9 * g, 1) + 0.05 * g) / 2) ** (1 / 2.2);
  ok(grey.sd < 5 && Math.abs(grey.mean - want) < 3, `of twelve, one grey: spread ${grey.sd.toFixed(1)}, level ${grey.mean.toFixed(1)}, want ${want.toFixed(1)}`);
  let last = null;
  for (const k of [40, 42, 44, 50, 58, 60]) last = shown(framesOf(k, 12, 0), last?.kept ?? null);
  ok(bytes(last.picture).equals(bytes(shown(twelve).picture)), 'with the sums kept from picture to picture: the same bytes');
  const other = shown(twelve, shown([59, 60], null, { ...sc, ev: sc.ev - 1 }).kept);
  ok(bytes(other.picture).equals(bytes(shown(twelve).picture)), 'sums of another scene are not used');
  const slow = (s) => ({ ...sc, exposure: { ...sc.exposure, camera: { shutter_s: s, aperture: 5.6 * Math.sqrt(s * 125), iso: 200 } } });
  const [a, b] = [1 / 30, 1 / 2].map((s) => middle(shown([60], null, slow(s)).picture).sd);
  ok(b > 0.9 * a, `a frame of 1/2 s is smeared over 1/30 s: spread ${b.toFixed(1)}, ${a.toFixed(1)} at 1/30 s`);
  ok(liveNdView(new Uint8Array(0x1000).fill(0xCD)) === undefined, 'the rule: no form, no answer');
  return { checks: t.checks, bad: t.bad };
}

export async function ndLiveRules() {
  const t = tester(), { ok } = t, fs = await import('node:fs'), path = await import('node:path');
  const { MODELS, romPath } = await import('../src/fw/models.mjs');
  const hs = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' ? v.toString(16) : v));
  const WANT = {
    E143: [0x505891eb, { get: 0x500417da, nd: 0x1e41, lv: 0x1e61, live: 0x5059ac71, tv: 0x5059a195, whole: 0x502d014f, count: 0x502d0238 }],
    E146: [0x50569a32, { get: 0x500423e1, nd: 0x1e41, lv: 0x1e61, live: 0x5057bbfa, tv: 0x5057b118, whole: 0x502e7f5b, count: 0x502e8044 }],
    E147: [0x50579d66, { get: 0x50042360, nd: 0x1e41, lv: 0x1e61, live: 0x5058c1e5, tv: 0x5058b556, whole: 0x502f986d, count: 0x502f9956 }],
    // (these have Live ND's live view too, in a form the rule does not read: where the settings take the two properties,
    // `mov 7745,d0` and `mov 7777,d0`, and the request tests their fields, N and N + 1, D)
    E134: [0x50447493, undefined, 0x504559f7, 119], E139: [0x50431d70, undefined, 0x5043e4ed, 122],
    E144: [0x5043454b, undefined, 0x50440f1b, 122], E148: [0x5043a075, undefined, 0x50446958, 118] };
  for (const [m, [ask, want, fill, field]] of Object.entries(WANT)) {
    const file = path.join(new URL('../../', import.meta.url).pathname, romPath(MODELS[m]));
    if (!fs.existsSync(file)) { notRun(`Live ND's live view, the rule on ${m}`, 'its main block is not unpacked'); continue; }
    const img = new Uint8Array(fs.readFileSync(file)), at = ask - 0x50000000;
    ok(hs(liveNdView(img)) === hs(want), `${m}: ${hs(liveNdView(img))}`);
    if (!want) {
      const at0 = fill - 0x50000000, lv = [...Array(0x30).keys()].some((k) => bytesAt(img, at0 + k, [0x2c, 0x61, 0x1e]));
      const test = [0xf8, null, field, 0xa0, 1, 0xc9, null, 0xf8, null, field + 1, 0xa0, 1, 0xc9];
      ok(bytesAt(img, at0, [0x2c, 0x41, 0x1e]) && lv && bytesAt(img, at, test), `${m}: the settings and the request's test in the other form`);
      continue;
    }
    const none = img.slice(), two = img.slice(), other = img.slice();
    none[at + 5] = 2; other[at + 10] += 1;
    two.set(img.subarray(at, at + 0x20), at - 0x1000);
    ok(/liveNdView: 1 of settings, 0 of request/.test(thrown(() => liveNdView(none))), `${m}, control: the request's test gone: ${thrown(() => liveNdView(none))}`);
    ok(/2 of request/.test(thrown(() => liveNdView(two))), `${m}, control: two of them are refused`);
    ok(/do not name the same fields/.test(thrown(() => liveNdView(other))), `${m}, control: another field in the request's test is refused`);
  }
  return { checks: t.checks, bad: t.bad };
}

// a session with the moving chart in the live view, in mode S; what it shows after `steps` of the live view's 1/15 s
async function start(extra = {}) {
  const x = await open(extra), { PlaySession } = await import('../src/lab/play.mjs'), { s, ca, idle, pl } = x, names = settingNames(MODEL);
  const scene = (change) => { pl.run_input({ type: 'scene', change }); ca.expose(); ca.pump(); idle(300); };
  const press = (k, ms) => { s.key(k, 'down'); ca.pump(); idle(100); s.key(k, 'up'); ca.pump(); idle(ms); };
  scene({ liveview: true, preset: 'chart', focus_m: 3 });      // (the chart's distance: the lens is wide open in the live view, S-SCENE)
  scene({ layer: { index: 0, speed: SPEED } });
  x.scene = scene;
  x.mode = (name) => { s.switch_input('mode_dial', s.status().mode_dial_positions.findIndex((p) => p.name === name)); ca.pump(); ca.expose(); idle(1500); };
  x.set = (values) => {
    const hooks = PlaySession.SET_HOOKS;
    PlaySession.SET_HOOKS = 20000;                  // (as test_livend.mjs)
    try { for (const [n, v] of Object.entries(values)) s.step(`SET:MODE_DIGITAL_${n}=${v}`.replace(/MODE_\w+/, (k) => names.id(k))); } finally { PlaySession.SET_HOOKS = hooks; }
    ca.pump(); idle(500); press('menu', 800); press('menu', 1500); ca.expose();
  };
  x.dial = (n) => { for (let k = 0; k < Math.abs(n); k++) { pl.run_input({ type: 'dial', id: 'main', detents: Math.sign(n) }); ca.pump(); ca.expose(); idle(200); } };
  let bank = null;
  const load = s.lv_load;
  s.lv_load = function lv_load(picture, ...more) { bank = middle(picture); return load.call(this, picture, ...more); };
  x.look = (steps) => {
    const seen = [];
    let shown = null;
    for (let k = 0; k < steps; k++) { idle(STEP_MS); shown = s.frame(); seen.push(bank.sd); }
    const [w, h, words] = shown, row = (h >> 1) * w;
    return { seen, bank, display: spread(Array.from({ length: w >> 1 }, (_, i) => words[row + (w >> 2) + i] & 255)), nd: s.lv_nd && { count: s.lv_nd.count, frames: s.lv_nd.frames } };
  };
  x.used = () => pl.stand_ins_in_use().includes(LABEL);
  x.tv = () => { const f = liveNdView(x.lab.image); return x.lab.call(f.tv, {}, null, null, 2000000).d0 << 16 >> 16; };
  x.mode('S');
  return x;
}
const close = (x) => { try { x?.pl.close_session(); } catch { /* the session has stopped */ } };
const part = async (what, run) => { const t = tester(); try { await run(t.ok); } catch (e) { t.ok(false, `${what}: ${String(e?.stack ?? e).slice(0, 900)}`); } return { checks: t.checks, bad: t.bad }; };
const text = (l) => `spreads ${l.seen.map((v) => v.toFixed(0))}; ${l.bank.sd.toFixed(1)} in the bank, ${l.display.sd.toFixed(1)} on the display, ${JSON.stringify(l.nd)}`;

export const ndLiveSession = () => part('Live ND in the live view', async (ok) => {
  const x = await start();
  x.set({ ND_NUMBER: ND8, ND_LV: 1, ND: 1 });
  x.dial(-8);
  const tv = x.tv(), want = Math.round(2 ** (-tv / 256) * (1 << ND8) / PERIOD), on = x.look(16);
  ok(on.nd?.count === want && want === 12, `the frames EXP asks for: ${on.nd?.count}, the shot's eight times ${(2 ** (tv / 256)).toFixed(1)} of a second in 1/30 s: ${want}`);
  ok(on.nd?.frames === want && on.bank.sd < 6, `LV Simulation on: the squares are gone: ${text(on)}`);
  ok(x.used(), `${LABEL} in use`);
  x.set({ ND_LV: 0 });
  const off = x.look(8);
  ok(off.nd === null && off.seen.every((v) => v > 40), `LV Simulation off: sharp: ${text(off)}`);
  ok(off.display.sd > 4 * on.display.sd, `and on the display: ${off.display.sd.toFixed(1)}, with it on ${on.display.sd.toFixed(1)}`);
  x.set({ ND_LV: 1 });
  const again = x.look(16), drop = again.seen.findIndex((v) => v < 6);
  ok(again.bank.sd < 6 && drop >= 0 && drop <= 7, `on again: gone after ${drop + 1} pictures: ${again.seen.map((v) => v.toFixed(0))}`);
  x.mode('P');
  const p = x.look(8);
  ok(p.nd === null && p.bank.sd > 40, `mode P, the setting still on: the firmware asks for none: ${text(p)}`);
  x.mode('S');
  const back = x.look(16);
  ok(back.nd?.count === want && back.bank.sd < 6, `back in mode S: ${text(back)}`);
  x.set({ ND: 0 });
  const none = x.look(8);
  ok(none.nd === null && none.bank.sd > 40, `Live ND off, LV Simulation on: sharp: ${text(none)}`);
  x.set({ ND: 1 });
  x.scene({ layer: { index: 0, speed: 0 } });
  const still = x.look(8);
  ok(still.nd === null && still.bank.sd > 40, `a scene that stands still: ${text(still)}`);
  close(x);
});

export const ndLiveControl = () => part('the mutant nd-lvsharp', async (ok) => {
  const x = await start({ x_mutant: 'nd-lvsharp' });
  x.set({ ND_NUMBER: ND8, ND_LV: 1, ND: 1 });
  x.dial(-8);
  const on = x.look(16);
  ok(on.nd === null && on.seen.every((v) => v > 40) && !x.used(), `the squares stay, ${LABEL} is not in use: ${text(on)}`);
  close(x);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const parts = { units: ndLiveUnits, rules: ndLiveRules, session: ndLiveSession, control: ndLiveControl }, which = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(parts);
  const none = which.find((k) => !parts[k]);
  if (none) { console.error(`test_ndlive.mjs: ${none}: not one of ${Object.keys(parts).join(', ')}`); process.exit(2); }
  let failed = 0;
  for (const k of which) {
    const r = await parts[k]();
    console.log(`Live ND in the live view on ${MODEL}, ${k}: ${r.checks - r.bad.length}/${r.checks}`);
    r.bad.forEach((v) => console.log('  ', v));
    failed += r.bad.length;
  }
  process.exit(failed ? 1 : 0);
}
