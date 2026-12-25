// The mode dial's B: BULB, LIVE TIME and LIVE COMP selected, BULB's shot held to S2's release, LIVE TIME's from one
// press to the next, LIVE COMP's preparation and its series to the first merge (docs/hle-gaps/4.3.md 4.3.76, 4.3.86;
// src/fw/facts.mjs exposureParams, src/lab/menu.mjs exposureParamsOf, src/lab/take.mjs STILL's exposure, live, comp):
//   bulbUnits    the rule of the exposure module's parameter init on synthetic bodies (either call form, the getter's
//                keeper direct or behind one wrapper; a keeper of another form, a second return, no init: none; two:
//                refused) and on every unpacked body (E143's by its disassembly, the others' as found, none elsewhere)
//   bulbSession  (the process's model, E143, E146 or E147; bin/test.mjs runs each in a process of its own) with
//                S-SCENE's live view: B shows Bulb with MODE_SHUTTER 0x8000, the main dial LiveTime (0x7fff) and
//                LiveComp (0x8001); M has its own time back; BULB with S2 held 2 s: no file before the release nor in
//                the dark frame after it, then one whose ExposureTime is the time held, S-DARKSUB in use; LIVE TIME: no
//                file while open, the running time drawn at each half second, then one file with the time open; LIVE
//                COMP: the first press gives the ready message and no file, the second stops at the image library's
//                merge after two frames; LIVE TIME read out by a half press: the display count goes on, and the end
//                stops at the image library's sum. Controls: M and P with S2 held 2 s keep the set and planned time;
//                with the limiter's getter word cleared, as before the init ran, B leaves MODE_SHUTTER at M's time and
//                shows it; with the mutant no-livetime LIVE TIME stops at its request
//   node emu/test/test_bulb.mjs [--units] [--session]       (OM_EMU_MODEL=E146 or E147 for those bodies)
import fs from 'node:fs';
import path from 'node:path';
import { exposureParams, EXPOSURE_PARAMS_E143 } from '../src/fw/facts.mjs';
import { MODELS, romPath } from '../src/fw/models.mjs';
import { expandImage } from '../src/fw/expand.mjs';
import { notRun } from './testrun.mjs';

const EMU = path.resolve(new URL('..', import.meta.url).pathname), REPO = path.dirname(EMU);
const tester = () => {
  const bad = [];
  let checks = 0;
  return { bad, ok: (cond, what) => { checks++; if (!cond) bad.push(what); }, get checks() { return checks; } };
};
const thrown = (f) => { try { f(); return null; } catch (e) { return e; } };
const hx = (v) => JSON.stringify(v, (k, x) => (typeof x === 'number' ? '0x' + x.toString(16) : x));

// the inits found on the unpacked bodies (X: the rule; E143's, E146's and E147's effect in a session)
const FOUND = {
  E143: EXPOSURE_PARAMS_E143,
  E146: { init: 0x502E83E1, getter: 0x6030A474, word: 0xA3361428 }, E147: { init: 0x502F9CF3, getter: 0x6031BD9F, word: 0xA335B3C8 },
  E148: { init: 0x5021BAD1, getter: 0x6023DABE, word: 0xA26FFA0C }, E144: { init: 0x50218D7C, getter: 0x6023AD82, word: 0xA26B0860 },
  E142: { init: 0x501ECFEA, getter: 0x6020DE9E, word: 0xA2743AEC }, E140: { init: 0x501EC7B8, getter: 0x6020D640, word: 0xA2741E00 },
  E139: { init: 0x5021A03E, getter: 0x6023C015, word: 0xA26ECFB4 }, E137: { init: 0x502082F2, getter: 0x6022A220, word: 0xA2668D24 },
  E134: { init: 0x5021B370, getter: 0x6023D357, word: 0xA28D2630 }, E133: { init: 0x501FAA8B, getter: 0x605FB8F6, word: 0x626768BC },
  E130: { init: 0x50209D1D, getter: 0x6060AB88, word: 0x626AE4D4 }, E125: { init: 0x5022FF49, getter: 0x60251E64, word: 0xA277AF50 },
};

// a synthetic body: the init at 0x100, its first call to 0x800, the getter given to 0x1000, the keeper there or, with
// `wrap`, called from there at 0x1100
function synth({ short = false, wrap = false, at = 0x100, img = new Uint8Array(0x2000), edit = null } = {}) {
  const v = new DataView(img.buffer);
  const call = (p, to) => {
    if (short) { img[p] = 0xcd; v.setInt16(p + 1, to - p, true); img.set([0, 0], p + 3); return p + 5; }
    img[p] = 0xdd; v.setInt32(p + 1, to - p, true); img.set([0, 0], p + 5); return p + 7;
  };
  const keep = (p) => { img.set([0x00, 0xfc, 0x81, 4, 0, 0, 0xa3, 0xfc, 0x80, 0, 0, 0, 0xa3, 0xde, 0, 0], p); };
  img.set([0x00, 0xfc, 0x82, 0x48, 0xde, 0xab, 0x62], at);
  let p = call(at + 7, 0x800);
  img.set([0xfc, 0xdc, 0x78, 0x56, 0x34, 0x60], p); p = call(p + 6, 0x1000);
  img.set([0xdf, 0, 4], p);
  if (wrap) { call(0x1000, 0x1100); keep(0x1100); } else keep(0x1000);
  edit?.(img);
  return img;
}

export function bulbUnits() {
  const t = tester(), { ok } = t, want = { init: 0x50000100, getter: 0x60345678, word: 0xA3000000 };
  for (const short of [false, true]) for (const wrap of [false, true]) {
    const r = exposureParams(synth({ short, wrap }));
    ok(hx(r) === hx(want), `synthetic, ${short ? 'd16' : 'd32'} calls, ${wrap ? 'a wrapper' : 'direct'}: ${hx(r)}`);
  }
  ok(exposureParams(new Uint8Array(0x2000)) === undefined, 'no init: undefined');
  ok(exposureParams(synth({ edit: (i) => { i[0x1007] = 0xfd; } })) === undefined, 'a keeper of another form: undefined');
  ok(exposureParams(synth({ edit: (i) => { i[0x100 + 7 + 7 + 6 + 7 + 2] = 8; } })) === undefined, 'an init with another return: undefined');
  const two = thrown(() => exposureParams(synth({ at: 0x300, img: synth() })));
  ok(two && /inits at 0x50000100, 0x50000300, want one/.test(two.message), `two inits refused: ${two?.message}`);
  let bodies = 0;
  for (const [m, o] of Object.entries(MODELS)) {
    const p = path.join(REPO, romPath(o));
    if (!fs.existsSync(p)) { notRun(`the parameter init's rule on ${m}`, 'its main block is not unpacked'); continue; }
    bodies++;
    const r = exposureParams(expandImage(new Uint8Array(fs.readFileSync(p)), { base: o.image_base, preload: [] }));
    ok(hx(r) === hx(FOUND[m]), `${m}: ${hx(r)}, want ${hx(FOUND[m])}`);
  }
  ok(bodies > 0, 'no unpacked body to read');
  return t;
}

const BULB = -32768, TIME = 32767, COMP = -32767, HOLD_MS = 2000, TIME_AREA = [120, 550, 250, 596];
export async function bulbSession() {
  const t = tester(), { ok } = t;
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { MODEL, ON_LAB_MODEL } = await import('../src/fw/model.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { FatVolume, mbrPartition } = await import('../refs/fat.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const { screenTexts } = await import('../src/lab/menuwalk.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = (mutant = null) => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(mutant && { x_mutant: mutant }), ...(ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' }) }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + Math.round(ms * 1e6); while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
    const names = s.status().mode_dial_positions.map((p) => p.name);
    const dial = (n) => { s.switch_input('mode_dial', names.indexOf(n)); ca.pump(); idle(1000); };
    const turn = (n) => { s.dial_input('main', n); ca.pump(); idle(1000); };
    const key = (k, a) => { s.key(k, a); ca.pump(); };
    const files = () => ca.images.filter((i) => i.file).length;
    const tv = () => (lab.get(4) << 16) >> 16;
    // a picture's ExposureTime from its file on the card, in seconds
    const exposure = (img) => {
      const card = s.storage.card, v = new FatVolume((lba, n) => card.read(lba, n), mbrPartition(card.read(0, 1)).start);
      const [a, b] = readExif(v.data(v.find(img.file.path.split('\\').slice(1).join('/')))).exif.get(0x829A);
      return a / b;
    };
    // the shutter time's place in the exposure row (900 x 600; the mode letter is left of it), as drawn: Bulb, LiveTime
    // and LiveComp are bitmaps, no strings the draw log could name (X)
    const time = () => {
      const [w, , words] = s.frame('boundary', true), [x0, y0, x1, y1] = TIME_AREA, h = createHash('sha256');
      for (let y = y0; y < y1; y++) h.update(new Uint8Array(words.buffer, words.byteOffset + 4 * (y * w + x0), 4 * (x1 - x0)));
      return h.digest('hex').slice(0, 12);
    };
    // a shot with S2 held: the files before the release, right after it and at the end; the held time by the lab's clock
    const shot = (ms) => {
      const n = files(), out = {};
      key('s1', 'down'); idle(500);
      const t0 = lab.lab_time(); key('s2', 'down'); idle(ms); out.held = files() - n;
      key('s2', 'up'); out.ms = (lab.lab_time() - t0) / 1e6; key('s1', 'up'); idle(ms / 2); out.dark = files() - n;
      idle(ms + 2500); out.end = files() - n;
      if (out.end) out.exif = exposure(ca.images.at(-1));
      return out;
    };
    // the strings on the screen; S2 pressed and let go, S1 down before it (`half`), up after it (`up`): S2's time, ms
    const texts = () => screenTexts(lab.draw_log, s.frame('boundary')).map((t) => t.text.trim());
    const tap = (half, up) => {
      if (half) { key('s1', 'down'); idle(500); }
      const at = lab.lab_time() / 1e6;
      key('s2', 'down'); idle(200); key('s2', 'up');
      if (up) key('s1', 'up');
      return at;
    };
    return { pl, s, lab, ca, idle, dial, turn, tv, time, shot, texts, tap, key, files, exposure };
  };
  const x = open(), { s, lab, idle, dial, turn, tv, time, shot } = x;
  idle(1000); s.scene_input({ liveview: true }); idle(200);
  dial('M'); const m = tv(), drawn = { M: time() };
  dial('B'); drawn.B = time();
  ok(tv() === BULB, `${MODEL}: B: MODE_SHUTTER ${tv()}`);
  turn(-1); drawn.TIME = time();
  ok(tv() === TIME, `${MODEL}: the main dial in B: MODE_SHUTTER ${tv()}`);
  turn(-1); drawn.COMP = time();
  ok(tv() === COMP, `${MODEL}: the main dial again: MODE_SHUTTER ${tv()}`);
  turn(1); turn(1);
  ok(new Set(Object.values(drawn)).size === 4 && time() === drawn.B, `${MODEL}: the time's place is drawn apart in M, BULB, LIVE TIME and LIVE COMP, and as before back at BULB: ${JSON.stringify(drawn)} ${time()}`);
  dial('M'); ok(tv() === m && m !== BULB, `${MODEL}: M has its time back: ${tv()} / ${m}`);
  const mShot = shot(HOLD_MS);
  ok(mShot.held === 1 && Math.abs(mShot.exif - 2 ** (-m / 256)) < 1e-3, `${MODEL}: M with S2 held keeps its time: ${hx(mShot)}`);
  dial('B'); ok(tv() === BULB, `${MODEL}: B again: ${tv()}`);
  const b = shot(HOLD_MS), used = x.pl.stand_ins_in_use();
  ok(b.held === 0 && b.dark === 0 && b.end === 1, `${MODEL}: BULB's file comes after the release and its dark frame: ${hx(b)}`);
  ok(b.exif * 1000 <= b.ms && b.exif * 1000 > b.ms - 250, `${MODEL}: BULB's ExposureTime ${b.exif} s, S2 held ${b.ms} ms`);
  ok(used.includes('S-DARKSUB') && used.includes('S-TAKEPIC'), `${MODEL}: S-DARKSUB in use: ${used.includes('S-DARKSUB')}`);
  dial('P'); const p = tv(), pShot = shot(HOLD_MS);
  ok(p !== BULB && pShot.held === 1 && pShot.exif < 0.5, `${MODEL}: P with S2 held keeps the planned time: ${p} ${hx(pShot)}`);
  // the control: no getter at the limiter's word, the lab's state before 4.3.76
  dial('M'); const timed = time(); lab.sim.write(FOUND[MODEL].word, new Uint8Array(4)); dial('B');
  ok(tv() === m && time() === timed, `${MODEL}: without the limiter's getter B keeps ${tv()} and draws ${time()}, M's ${timed} (the control)`);
  lab.sim.write(FOUND[MODEL].word, new Uint8Array(new Uint32Array([FOUND[MODEL].getter]).buffer));
  // LIVE TIME, S1 held from the first press of S2 to the second: no half press asks for a readout in between
  const { ca, texts, tap, key, files, exposure } = x, clock = () => texts().find((v) => /^\d\d:\d\d\.\d$/.test(v));
  dial('M'); dial('B'); turn(-1);
  const n = files(), from = tap(true, false), clocks = [];
  for (let k = 0; k < 4; k++) { idle(k ? 500 : 1000); clocks.push(clock()); }
  const held = files() - n, to = tap(false, true); idle(1000);
  const dark = files() - n; idle(to - from + 2500);
  const end = files() - n, live = end ? exposure(ca.images.at(-1)) * 1000 : 0;
  ok(tv() === TIME && held === 0 && dark === 0 && end === 1, `${MODEL}: LIVE TIME's one file comes after its end and its dark frame: ${tv()} ${held} ${dark} ${end}`);
  ok(new Set(clocks).size === 4 && !clocks.includes(undefined), `${MODEL}: LIVE TIME's running time is drawn: ${clocks}`);
  ok(live <= to - from && live > to - from - 250, `${MODEL}: LIVE TIME's ExposureTime ${live} ms, ${to - from} ms from press to press`);
  // LIVE COMP
  const READY = 'Ready for composite shooting', shots = files();
  turn(-1);
  const asked = texts().includes(READY); tap(true, true); idle(4000);
  const ready = texts().includes(READY);
  ok(tv() === COMP && files() === shots && !asked && ready, `${MODEL}: LIVE COMP's first press prepares, without a picture: ${tv()} ${files() - shots} ${asked} ${ready}`);
  const c = thrown(() => { tap(true, true); idle(3000); });
  ok(c && /LIVE COMP: the image library's merge of the series' frames .* is not modelled: asked after frame 2 of 500 ms/.test(c.message), `${MODEL}: LIVE COMP's second press runs the series to its merge: ${c?.message.slice(0, 300)}`);
  x.pl.close_session?.();
  // LIVE TIME with a half press while it is open: a readout, whose sum with the end's is not modelled
  const live_time = (mutant) => { const y = open(mutant); y.idle(1000); y.s.scene_input({ liveview: true }); y.idle(200); y.dial('B'); y.turn(-1); return y; };
  const y = live_time(), counts = [];
  const h = thrown(() => {
    y.tap(true, true); y.idle(1000); counts.push(y.texts().find((v) => /^\d+\/\d+$/.test(v)));
    y.key('s1', 'down'); y.idle(800); counts.push(y.texts().find((v) => /^\d+\/\d+$/.test(v)));
    y.tap(false, true); y.idle(1000);
  });
  ok(/^0\//.test(counts[0]) && /^1\//.test(counts[1]), `${MODEL}: a half press reads LIVE TIME out: display count ${counts}`);
  ok(h && /LIVE TIME: the image library's sum .* is not modelled; 1 readout taken while it was open/.test(h.message), `${MODEL}: its end stops at the sum: ${h?.message.slice(0, 300)}`);
  y.pl.close_session?.();
  // the control: without LIVE TIME's request and readout events its first press stops, as before 4.3.86
  const z = live_time('no-livetime'), old = thrown(() => { z.tap(true, true); z.idle(1000); });
  ok(old && /in StlLiveTake is a live exposure's \(LIVE TIME\): its readouts while exposing are not modelled/.test(old.message), `${MODEL}: without the readout events LIVE TIME stops at its request (the control): ${old?.message.slice(0, 300)}`);
  z.pl.close_session?.();
  return t;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = !process.argv.includes('--units') && !process.argv.includes('--session');
  let bad = 0;
  const report = (name, r) => { console.log(`${name}: ${r.checks - r.bad.length}/${r.checks}`); r.bad.forEach((x) => console.log('  ', x)); bad += r.bad.length; };
  if (all || process.argv.includes('--units')) report('the exposure module\'s parameter init: the rule', bulbUnits());
  if (all || process.argv.includes('--session')) report(`the mode dial's B in play (${process.env.OM_EMU_MODEL ?? 'E143'})`, await bulbSession());
  process.exit(bad ? 1 : 0);
}
