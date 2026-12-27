// S-RELSEQ's LIVE TIME and LIVE COMP on the bodies before the OM-1 (src/lab/liveshot.mjs, src/fw/facts-live.mjs,
// src/lab/drive.mjs openExposure; docs/model-survey.md finding 208), under control camapp 1:
//   liveshotUnits  (firmware-free) which settings make an exposure one that the keys end; the frame time; the presses,
//                  the updates and the limit of an open one; the prepared state given up
//   timeSession    (firmware) M or B at MODE_SHUTTER 32767: S2 going up ends nothing, the GUI draws a new running time
//                  each half second, a half press counts a readout, PLAY and the dial change nothing, the second press
//                  ends it: one file whose ExposureTime is the time it was open; the bulb limit ends one too. Controls: the mutants no-livetime (the stop by name before this) and
//                  no-liveupdate (no time on the screen)
//   compSession    (firmware) -32767, or the scene mode on the bodies without M: the first press gives no file and the
//                  screen "Ready for composite shooting"; PLAY gives the preparation up, INFO does not; the next press
//                  starts the series, which stops by name at the merge of its second frame, or at a press before it. With
//                  MODE_NR off the first press starts it, with nothing prepared; control: the mutant comp-prepare
//   liveRule       (firmware) the rule's places on the body, and that a changed byte in each form refuses it
//   node emu/test/test_liveshot.mjs [--units] [--time] [--comp] [--rule]   (exit 1 on a failure)
if (import.meta.url === `file://${process.argv[1]}`) process.env.OM_EMU_MODEL ??= 'E144';
import { FRAME_MS, checker, openRelease } from './test_relseq.mjs';

// one body of each GUI, and E145 (TG-7), which has LIVE COMP alone, as a scene mode
export const LIVE_BODIES = ['E144', 'E130', 'E118', 'E145'];
const J = JSON.stringify, MODE_SHUTTER = 4, MODE_EXPOSE = 24, MODE_NR = 35, MODE_RECVIEW = 19, TIME = 32767, COMP = -32767, READY = 'Ready for composite shooting';
const s16 = (v) => (v << 16) >> 16;

export async function liveshotUnits() {
  const u = checker(), { ok } = u;
  const { openExposure } = await import('../src/lab/drive.mjs');
  const { LiveShot, frameTime } = await import('../src/lab/liveshot.mjs');
  const kind = (mode, tv) => openExposure((id) => ({ [MODE_EXPOSE]: mode, [MODE_SHUTTER]: tv & 0xffff })[id])?.kind ?? null;
  const by_tv = [-32768, TIME, COMP, 2048].map((tv) => kind(6, tv)), by_mode = [58, 210, 200, 204, 209, 3].map((m) => kind(m, 2048));
  ok(by_tv.join() === 'BULB,LIVE TIME,LIVE COMP,' && by_mode.join() === 'BULB,LIVE TIME,LIVE COMP,LIVE COMP,LIVE COMP,', `the kinds by MODE_SHUTTER in M ${J(by_tv)}, by MODE_EXPOSE ${J(by_mode)}`);
  ok(kind(3, -32768) === null, `MODE_SHUTTER's BULB left over in P is none: ${kind(3, -32768)}`);
  ok(frameTime(256) === 500 && frameTime(0) === 1000 && frameTime(-1536) === 64000, `the frame time: ${[256, 0, -1536].map(frameTime)}`);
  // an open exposure over a made-up memory and settings
  const make = (settings = {}) => {
    const words = new Map(), posts = [], ended = [], get = { [MODE_EXPOSE]: 6, [MODE_SHUTTER]: TIME, [MODE_NR]: 16, ...settings };
    const x = Object.create(LiveShot.prototype), t = { ns: 0 };
    const sim = { u32: (a) => words.get(a) ?? 0, write: (a, b) => words.set(a, new DataView(b.buffer, b.byteOffset).getUint32(0, true)) };
    const ca = { s: { opts: {} }, log: [], bulb: null, post_all: (l, picture) => posts.push(...l.map(([n]) => (picture ? `${n}!` : n))), open_exposure: () => openExposure((id) => get[id]), bulb_end: () => { ended.push(t.ns / 1e6); x.close(); } };
    Object.assign(x, { ca, lab: { lab_time: () => t.ns, sim, get: (id) => get[id] }, f: { attrs: 0x100, funcs: 0x200, ready: 19 }, ids: (p) => ({ 55073: 90, 60874: 91, 39586: 92, 33857: MODE_NR })[p], open: null, left: false });
    const to = (ms) => { t.ns = ms * 1e6; x.tick(); };
    return { x, ca, posts, ended, words, get, to };
  };
  const LIMITS = { 90: 2, 91: 256, 92: 1 };
  {
    const a = make(LIMITS);
    a.words.set(0x100, 1);
    a.x.start('LIVE TIME');
    const open = [0, 1, 2, 3].map((k) => (a.words.get(0x100 + 4 * k) ?? 0).toString(16)).join();
    a.to(499); a.to(500); a.to(1700);
    const steps = a.x.open.steps, n = a.posts.length;
    a.x.key([]); a.x.key(['s1']); a.x.key(['s1']); a.x.key(['s1']);
    const count = a.x.open.count;
    a.x.key(['s2']);
    ok(open === '10004f,6,0,4' && steps === 3 && n === 2 && count === 2 && J(a.ended) === '[1700]' && a.words.get(0x100) === 1 && a.x.open === null,
      `LIVE TIME: the words ${open}, ${steps} steps, ${n} updates, the count ${count} (at most 2), ended ${J(a.ended)}, word 0 after it ${a.words.get(0x100)}`);
    const b = make(LIMITS);
    b.x.start('LIVE TIME');
    b.to(59999); const before = b.ended.length;
    b.to(60000);
    ok(before === 0 && J(b.ended) === '[60000]', `the bulb limit of 1 min: ${before}, ${J(b.ended)}`);
    let e = null;
    try { make({ ...LIMITS, 92: 0 }).x.start('LIVE TIME'); } catch (err) { e = err.message; }
    ok(/bulb limit 0/.test(e ?? ''), `a limit of 0 is refused: ${e}`);
  }
  {
    const a = make({ ...LIMITS, [MODE_SHUTTER]: COMP }), refused = (f) => { try { f(); return null; } catch (e) { return e.message; } };
    a.x.start('LIVE COMP');
    a.x.key(['s2']);
    a.to(999);
    const early = a.x.ready;
    a.to(1000);
    ok(!early && a.x.ready && a.x.open === null && a.posts.join() === 'NR_EXPOSE,NR_UPDATE,END_NR_EXPOSE,END_EXPOSE,START_THROUGH_IMAGE_PROCESS,END_SHOOTING_PICTURE', `LIVE COMP's preparation: ready ${early}, ${a.x.ready}; ${a.posts.join()}`);
    a.to(1500);
    const kept = a.x.ready;
    a.get[MODE_SHUTTER] = TIME; a.to(1600);
    const other = a.x.ready;
    a.get[MODE_SHUTTER] = COMP; a.x.ready = true; a.x.left = true; a.to(1700);
    ok(kept && !other && !a.x.ready, `the prepared state: kept ${kept}, at LIVE TIME ${other}, at the service's end ${a.x.ready}`);
    a.x.ready = true;
    a.x.start('LIVE COMP');
    a.to(2300);
    const stop = refused(() => a.x.key(['s2'])), merge = refused(() => a.to(2700));
    ok(/^S-RELSEQ: LIVE COMP: the series' end is not modelled: asked after frame 1 of 500 ms$/.test(stop ?? '') && /the merge of the series' frames is not modelled: asked after frame 2 of 500 ms$/.test(merge ?? ''), `the series: ${stop} | ${merge}`);
    const off = make({ ...LIMITS, [MODE_SHUTTER]: COMP, [MODE_NR]: 0 }), DARK = 0x40000;
    off.x.start('LIVE COMP');
    ok(off.x.open.kind === 'series' && off.posts.length === 0 && !(off.words.get(0x100) & DARK), `LIVE COMP with MODE_NR off: ${off.x.open.kind}, ${off.posts.join()}, word 0 ${off.words.get(0x100)}`);
    off.ca.s.opts.mutant = 'comp-prepare'; off.x.start('LIVE COMP');
    ok(off.x.open.kind === 'prepare', `the mutant comp-prepare: ${off.x.open.kind}`);
  }
  return u;
}

const shutter = (x) => s16(x.s.lab.get(MODE_SHUTTER));
const turn = (x, n) => { x.s.dial_input('main', n); x.cam.pump(); x.idle(300); };
const press = (x, ms) => { x.edge('s1', 'down', 200); const t = x.s.lab.lab_time(); x.edge('s2', 'down', ms); x.edge('s2', 'up', 0); x.edge('s1', 'up', 0); return t; };
// the texts on the screen, '' where nothing cleared it whole
async function reader(x) {
  const { screenTexts } = await import('../src/lab/menuwalk.mjs');
  return () => { try { return screenTexts(x.s.lab.draw_log, x.s.frame('boundary')).map((t) => t.text.trim().replace(/\s+/g, ' ')).join('|'); } catch { return ''; } };
}
// the running time in them, drawn as one text or in its parts
const clock = (text) => /\d\d:\d\d\.\d/.exec(text.replace(/\|/g, ''))?.[0] ?? null;

// the camera's own way to the value: the dial's B, or M and on past 60 s (E118 with its lever at 1, where the dials do it)
async function openAt(value, mutant) {
  const x = await openRelease(mutant), { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL === 'E118') { x.s.switch_input('lever', 1); x.idle(1500); }
  const names = x.s.status().mode_dial_positions.map((p) => p.name);
  x.s.set(MODE_RECVIEW, 0);
  x.s.switch_input('mode_dial', names.indexOf(names.includes('B') ? 'B' : 'M'));
  x.cam.pump();
  x.idle(1000);
  for (let n = 0; n < 80 && shutter(x) !== value; n++) turn(x, -1);
  return x;
}

export async function timeSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  if (MODEL === 'E145') return u;
  const { openVolume } = await import('../refs/volume.mjs');
  const { readExif } = await import('../refs/exif.mjs');
  const exposure = (x) => {
    const v = openVolume((lba, n) => x.s.storage.card.read(lba, n)), [a, b] = readExif(v.data(v.find(x.cam.images.at(-1).file.path.split('\\').slice(1).join('/')))).exif.get(0x829A);
    return 1000 * a / b;
  };
  {
    const x = await openAt(TIME);
    try {
      const text = await reader(x);
      ok(shutter(x) === TIME, `${MODEL}: MODE_SHUTTER ${shutter(x)}`);
      const n = x.files().length, t0 = press(x, 200), seen = [];
      for (let k = 0; k < 4; k++) { x.idle(500); seen.push(clock(text())); }
      const count = /\b(\d+)\/24/.exec(text())?.[1];
      ok(x.files().length === n && new Set(seen).size === 4 && !seen.includes(null) && count === '0', `${MODEL}: LIVE TIME open: ${x.files().length - n} file(s), the times ${J(seen)}, the count ${count}`);
      const focus = x.posts.filter(([, k]) => k === 'START_FOCUS').length;
      x.edge('s1', 'down', 100); x.edge('s1', 'up', 700);
      ok(/\b1\/24/.test(text()) && x.posts.filter(([, k]) => k === 'START_FOCUS').length === focus, `${MODEL}: a half press while it is open: ${text()}`);
      x.press('play', 300);
      turn(x, 1);
      ok(shutter(x) === TIME && x.files().length === n && x.cam.bulb !== null, `${MODEL}: PLAY and the dial while it is open: MODE_SHUTTER ${shutter(x)}, ${x.files().length - n} file(s)`);
      const t1 = press(x, 200);
      x.idle(600);
      const ms = exposure(x), at = (name) => x.posts.find(([, k]) => k === name)?.[0], open = at('END_EXPOSE') - at('START_EXPOSE');
      ok(x.files().length === n + 1 && Math.abs(ms - open) <= FRAME_MS && Math.abs(open - (t1 - t0) / 1e6) <= 2 * FRAME_MS && x.posts.at(-1)[1] === 'START_THROUGH_IMAGE_PROCESS',
        `${MODEL}: the second press: ${x.files().length - n} file(s), ExposureTime ${ms} ms, open ${open} ms, ${(t1 - t0) / 1e6} ms between the presses, ${x.posts.at(-1)[1]}`);
      // the limit, 1 minute, ends one that no press does
      const { settingIds } = await import('../src/lab/drive.mjs');
      x.s.set(settingIds(x.s.lab.image)(39586), 1);
      press(x, 200);
      x.idle(59000);
      const before = x.files().length;
      x.idle(2000);
      ok(before === n + 1 && x.files().length === n + 2 && Math.abs(exposure(x) - 60000) <= FRAME_MS, `${MODEL}: the bulb limit of 1 min: ${before - n}, ${x.files().length - n} file(s), ExposureTime ${exposure(x)} ms`);
    } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  {
    const x = await openAt(TIME, 'no-livetime');
    let e = null;
    try { press(x, 200); } catch (err) { e = err.message; }
    ok(/^S-RELSEQ: a LIVE TIME shot \(MODE_SHUTTER, setting 4, 32767\) is not modelled/.test(e ?? '') && x.files().length === 0, `${MODEL}, the mutant no-livetime: ${e}`);
    x.close();
  }
  {
    const x = await openAt(TIME, 'no-liveupdate');
    try {
      const text = await reader(x);
      press(x, 200);
      x.idle(1500);
      ok(clock(text()) === null && x.cam.bulb !== null, `${MODEL}, the mutant no-liveupdate: ${text()}`);
    } catch (e) { ok(false, `${MODEL}, the mutant no-liveupdate: ${e.message.slice(0, 400)}`); }
    x.close();
  }
  return u;
}

export async function compSession() {
  const u = checker(), { ok } = u;
  const { MODEL } = await import('../src/fw/model.mjs');
  const scene = MODEL === 'E145';
  const open = async (mutant) => {
    if (!scene) return openAt(COMP, mutant);
    // the scene menu's Nightscapes, then the dial to Live Composite
    const x = await openRelease(mutant);
    x.s.switch_input('mode_dial', x.s.status().mode_dial_positions.map((p) => p.name).indexOf('SCENE_NAVIGATION'));
    x.cam.pump();
    x.idle(700);
    for (const k of ['down', 'right', 'ok']) x.press(k, 700);
    for (let n = 0; n < 8 && x.s.lab.get(MODE_EXPOSE) !== 200; n++) { turn(x, 1); x.idle(400); }
    return x;
  };
  const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
  const x = await open();
  try {
    const text = await reader(x), ready = () => (scene ? x.cam.live.ready : x.cam.live.ready && text() === READY), n = x.files().length;
    ok(scene ? x.s.lab.get(MODE_EXPOSE) === 200 : shutter(x) === COMP, `${MODEL}: MODE_EXPOSE ${x.s.lab.get(MODE_EXPOSE)}, MODE_SHUTTER ${shutter(x)}`);
    press(x, 200);
    x.idle(3000);
    ok(x.files().length === n && ready() && x.cam.bulb === null, `${MODEL}: LIVE COMP's first press: ${x.files().length - n} file(s), ${text()}`);
    x.press('info', 700);
    ok(x.cam.live.ready, `${MODEL}: INFO keeps the preparation`);
    x.press('play', 1000);
    x.press('s1', 1000);
    ok(!x.cam.live.ready, `${MODEL}: PLAY gives it up`);
    press(x, 200);
    x.idle(3000);
    ok(x.files().length === n && ready(), `${MODEL}: prepared again: ${x.files().length - n} file(s), ${text()}`);
    press(x, 200);
    x.idle(700);
    const time = clock(text());
    ok(scene || time === '00:00.5', `${MODEL}: the series' running time ${time}`);
    const e = thrown(() => x.idle(3000));
    ok(/^S-RELSEQ: LIVE COMP: the merge of the series' frames is not modelled: asked after frame 2 of \d+ ms/.test(e ?? '') && x.files().length === n, `${MODEL}: the series' first frame and the stop after it: ${e}`);
  } catch (e) { ok(false, `${MODEL}: ${e.message.slice(0, 400)}`); }
  x.close();
  // noise reduction off: the application holds the series open at the first press (facts-live.mjs), as E143's own does
  for (const mutant of [undefined, 'comp-prepare']) {
    const y = await open(mutant), who = `${MODEL}, MODE_NR off${mutant ? `, the mutant ${mutant}` : ''}`;
    try {
      const text = await reader(y);
      y.s.set(MODE_NR, 0);
      y.cam.pump();
      y.idle(500);
      const n = y.files().length, e = thrown(() => { press(y, 200); y.idle(700); }), time = clock(text()), dark = y.posts.filter(([, k]) => /NR_/.test(k)).length;
      if (mutant) ok(e === null && y.cam.live.open?.kind !== 'series' && dark > 0, `${who}: ${e}, ${y.cam.live.open?.kind}, ${dark} callbacks of the noise reduction`);
      else {
        ok(e === null && y.cam.live.open?.kind === 'series' && !y.cam.live.ready && dark === 0 && (scene || time === '00:00.5'), `${who}: the first press: ${e}, ${y.cam.live.open?.kind}, the running time ${time}, ${dark} callbacks of the noise reduction`);
        const f = thrown(() => y.idle(3000));
        ok(/^S-RELSEQ: LIVE COMP: the merge of the series' frames is not modelled: asked after frame 2 of \d+ ms/.test(f ?? '') && y.files().length === n, `${who}: the stop after the first frame: ${f}`);
      }
    } catch (e) { ok(false, `${who}: ${e.message.slice(0, 400)}`); }
    y.close();
  }
  return u;
}

export async function liveRule() {
  const u = checker(), { ok } = u;
  const { MODEL, MODEL_INFO, IMAGE_BASE } = await import('../src/fw/model.mjs');
  const { loadImage } = await import('../checks/lib/env.mjs');
  const { expandImage } = await import('../src/fw/expand.mjs');
  const { liveBulb } = await import('../src/fw/facts-live.mjs');
  const img = expandImage(new Uint8Array(loadImage()), { base: IMAGE_BASE, preload: MODEL_INFO.preload ?? [] }), f = liveBulb(img), rt = (a) => a >= IMAGE_BASE && a < 0x70000000;
  ok(rt(f.attrs) && rt(f.funcs) && [18, 19].includes(f.ready) && f.count - f.time > 0x20 && f.count - f.time < 0x40 && f.cbs.UPDATE_LIVEBULB === 253, `${MODEL}: ${J(f)}`);
  // a byte changed in each form: the live bits' test, the ready state's compare, the getter after the time's
  const at = (pat) => { for (let o = 0; o < img.length; o++) { let k = 0; while (k < pat.length && (pat[k] === null || img[o + k] === pat[k])) k++; if (k === pat.length) return o; } return -1; };
  const six = Array(6).fill(null);
  for (const [what, o] of [['the live bits', at([0x80, 1, 0xdd, ...six, 0xfc, 0xec, 4, 0, 0, 0x10, 0xc8, null, 0x88, 0xdd, ...six, 0xfa, 0xec, 0, 1, 0xc9]) + 11], ['the ready test', at([0x80, null, 0xdd, ...six, 0xa0, 1, 0xc8, 3, 0, null, 0xfc, 0xcc]) + 12], ['the count getter', f.count - 0x50000000 + 1]]) {
    const was = img[o];
    img[o] ^= 0x40;
    let e = null;
    try { liveBulb(img); } catch (err) { e = err.message; }
    img[o] = was;
    ok(/^liveBulb: /.test(e ?? ''), `${MODEL}: a changed byte in ${what} (${(0x50000000 + o).toString(16)}): ${e}`);
  }
  return u;
}

export const LIVE_PARTS = [['--units', 'LIVE TIME and LIVE COMP, units', liveshotUnits], ['--time', 'LIVE TIME', timeSession], ['--comp', 'LIVE COMP', compSession], ['--rule', 'the rule', liveRule]];
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  let n = 0;
  for (const [flag, name, fn] of LIVE_PARTS) {
    if (argv.length && !argv.includes(flag)) continue;
    const u = await fn();
    console.log(`${name}: ${u.checks - u.bad.length}/${u.checks}`);
    u.bad.forEach((x) => console.log('  ', x));
    n += u.bad.length;
  }
  process.exit(n ? 1 : 0);
}
