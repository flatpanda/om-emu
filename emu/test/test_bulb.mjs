// The mode dial's B: BULB, LIVE TIME and LIVE COMP selected, and BULB's shot held to S2's release (docs/hle-gaps/4.3.md
// 4.3.76; src/fw/facts.mjs exposureParams, src/lab/menu.mjs exposureParamsOf, src/lab/take.mjs STILL.exposure):
//   bulbUnits    the rule of the exposure module's parameter init on synthetic bodies (either call form, the getter's
//                keeper direct or behind one wrapper; a keeper of another form, a second return, no init: none; two:
//                refused) and on every unpacked body (E143's by its disassembly, the others' as found, none elsewhere)
//   bulbSession  (the process's model, E143, E146 or E147; bin/test.mjs runs each in a process of its own) with
//                S-SCENE's live view: B shows Bulb with MODE_SHUTTER 0x8000, the main dial LiveTime (0x7fff) and
//                LiveComp (0x8001); M has its own time back; BULB with S2 held 2 s: no file before the release nor in
//                the dark frame after it, then one whose ExposureTime is the time held, S-DARKSUB in use; LIVE COMP's
//                shot stops with its name. Controls: M and P with S2 held 2 s keep the set and the planned time; with
//                the limiter's getter word cleared, as before the init ran, B leaves MODE_SHUTTER at M's time and shows
//                it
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
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const open = () => {
    const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, ...(ON_LAB_MODEL ? {} : { camapp: '3', cpu2: 'native', cpu3: 'native' }) }, env);
    pl.open_session();
    const s = pl.session, lab = s.lab, ca = s.camapp;
    const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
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
    return { pl, s, lab, idle, dial, turn, tv, time, shot };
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
  dial('M'); dial('B'); turn(-1); turn(-1);
  const c = tv() === COMP ? thrown(() => shot(HOLD_MS)) : new Error(`LIVE COMP not selected: ${tv()}`);
  ok(c && /Live Composite's \(Tv 0x8001\): its frames and their merging are not modelled/.test(c.message), `${MODEL}: LIVE COMP's shot stops with its name: ${c?.message.slice(0, 300)}`);
  x.pl.close_session?.();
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
