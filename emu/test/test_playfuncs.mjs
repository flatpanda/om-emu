// What playback does with a picture under control camapp 3 on a body before the OM-1 (docs/model-survey.md finding 223;
// OM_EMU_MODEL, one of the thirteen of finding 213): the application's requests to the play module, traced by number at
// their two entries, and what the card holds afterwards, read by the independent reader.
//   playFuncs        from the single view with three pictures: Share Order, Rotate, Print Order and Protect in the wizard,
//                    the protected picture that Erase leaves, INFO, the enlarged view and its arrows, the index view and
//                    the calendar; on E148 the Rating instead. Each step's requests are the ones listed here, in order,
//                    the asynchronous and the synchronous ones each by themselves
//   resetProtect     two pictures protected (attribute 0x21), the Playback Menu's Reset Protect, Yes: both are 0x20 and
//                    nothing else of them changed (S-MDAEND ends the media control's command 5), and Erase then takes
//                    one. Control: without that end a second Reset Protect finds the first still running
//   slideShow        E142, E145, E130 and E125: two pictures, the Playback Menu's slideshow: the display shows one, the
//                    other and the first again, each after ID_ST_SLIDE_FADE (H-EFFECTSTART), and OK ends in the single
//                    view. Controls: without EFFECT's tasks the first fade never ends, on E130 without S-PLAYBGM the
//                    session stops in the NAND driver
//   node emu/test/test_playfuncs.mjs [--funcs | --reset | --slide]
import { fileURLToPath } from 'node:url';
import { START_KEYS } from './test_playold.mjs';

const SINGLE = 'SS_PLAY_SINGLE/ID_ST_DISP_SIMPLE', WIZARD = 'SS_MENU_MAIN/ID_ST_WIZARD_MENU_ENTRY', SHOW = 'SS_PLAY_MOVIE_SLIDE/ID_ST_SLIDE', FADE = `${SHOW}_FADE`;
// the play module's request entries (E143's addresses): the asynchronous one, whose object holds the request, and the
// synchronous one, the number in d0
const EXECUTE = 0x50ad26fb, SYNC = 0x50ad4166, REQUEST = 236;
export const SLIDE_BODIES = ['E142', 'E145', 'E130', 'E125'];
// the wizard's rows below its first, and the Playback Menu's place: tabs down from the first, rows down in the tab (X)
const PROTECT_ROW = { E130: 3, E125: 3, E148: 3 }, RESET_ROW = { E144: 3, E139: 3, E134: 3, E137: 3, E142: 4, E145: 4, E130: 4, E125: 4 };
const ERASE_BY_WIZARD = ['E145'];

export async function openPlay({ how, options = {} } = {}) {
  const { MODEL } = await import('../src/fw/model.mjs');
  const { PORTS } = await import('../src/fw/ports.mjs');
  const { loadImage, loadBlock, loadNand, createHash } = await import('../checks/lib/env.mjs');
  const { Player } = await import('../src/lab/player.mjs');
  const { PLAYER_PARSER } = await import('../scenarios/session_replay.mjs');
  const { openVolume } = await import('../refs/volume.mjs');
  const env = { rom: loadImage(), resBlock: loadBlock(), nand: loadNand(), createHash, wallClock: () => performance.now() / 1000 };
  const pl = new Player({ ...PLAYER_PARSER, no_browser: true, idle: 'off', a15: 'on', out: '<out>', no_wait_on_error: true, camapp: '3', ...(how ? { x_mutant: how } : {}), ...options }, env);
  pl.open_session();
  const s = pl.session, lab = s.lab, ca = s.camapp, st = s.storage, { bus, imgpipeold: pipe } = lab.sim.m.devices;
  const idle = (ms) => { const to = lab.lab_time() + ms * 1e6; while (lab.lab_time() < to) s.idle_slice(Math.min(to, lab.lab_time() + 50e6)); };
  const gui = () => s.status().gui_name, reach = (name, ms = 4000) => { for (let t = 0; t < ms && gui() !== name; t += 100) idle(100); return gui() === name; };
  const press = (k, after = 1500) => { s.key(k, 'down'); ca.pump(); idle(150); s.key(k, 'up'); ca.pump(); idle(after); };
  const dial = (which, d, after = 1500) => { s.dial_input(which, d); ca.pump(); idle(after); };
  const shoot = (preset) => {
    s.scene_input({ preset }); idle(300);
    s.key('s1', 'down'); ca.pump(); idle(600); s.key('s2', 'down'); ca.pump(); idle(700); s.key('s2', 'up'); ca.pump(); s.key('s1', 'up'); ca.pump(); idle(2000);
  };
  const sent = { a: [], s: [] };
  lab.observe(PORTS[MODEL][EXECUTE], (l, r) => { const q = lab.sim.u32((r.a0 >>> 0) + REQUEST) >>> 0; if (q) sent.a.push(lab.sim.u32(q) >>> 0); }, 'the test\'s requests');
  lab.observe(PORTS[MODEL][SYNC], (l, r) => sent.s.push(r.d0 >>> 0), 'the test\'s synchronous requests');
  const taken = () => { const t = `a${sent.a.splice(0)} s${sent.s.splice(0)}`; return t; };
  // the card's files as the independent reader finds them: name -> {attr, data}
  const files = () => {
    const vol = openVolume((lba, n) => st.card.read(lba, n)), out = new Map();
    const walk = (d, at) => { for (const e of vol.list(d)) { if (e.name === '.' || e.name === '..') continue; if (e.dir) walk(e, `${at}${e.name}/`); else out.set(`${at}${e.name}`, { attr: e.attr, data: Uint8Array.from(vol.data(e)) }); } };
    walk(undefined, '');
    return out;
  };
  const rows = (at, pitch, bytes, h) => { const o = new Uint8Array(bytes * h); for (let y = 0; y < h; y++) bus.read(at + y * pitch, o, y * bytes, bytes); return o; };
  idle(1500);
  for (const k of START_KEYS[MODEL] ?? []) press(k);
  s.scene_input({ liveview: true });
  return { MODEL, pl, s, lab, ca, st, bus, pipe, idle, gui, reach, press, dial, shoot, taken, files, rows, sha: (b) => createHash('sha256').update(b).digest('hex').slice(0, 16) };
}

async function session(tag, opts, body) {
  const bad = [];
  let checks = 0, p = null;
  const ok = (cond, what) => { checks++; if (!cond) bad.push(`${process.env.OM_EMU_MODEL ?? 'E143'}, ${tag}${opts.how ? `, ${opts.how}` : ''}: ${what}`); };
  try { p = await openPlay(opts); await body(p, ok); } catch (e) { bad.push(`${process.env.OM_EMU_MODEL}, ${tag}${opts.how ? `, ${opts.how}` : ''}: ${String(e?.stack ?? e).slice(0, 700)}`); }
  finally { try { p?.pl.close_session?.(); } catch { /* the session stopped */ } }
  return { checks, bad };
}

const times = (n, k) => Array(n).fill(k);
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const pictures = (m) => [...m.keys()].filter((k) => /\.JPG$/.test(k)).sort();
const orientation = async (data) => { const { readExif } = await import('../refs/exif.mjs'); return readExif(data)?.ifd0.get(0x112) ?? null; };

// one wizard function: its keys from the single view, and the requests of each key after the OK that opens the wizard
async function walk(p, ok, what, keys) {
  for (const [i, [key, want, state]] of keys.entries()) {
    if (key.startsWith('dial')) p.dial('main', +key.slice(4)); else p.press(key);
    const got = p.taken();
    if (want !== null) ok([want].flat().includes(got), `${what}, key ${i + 1} (${key}): requests ${got}, not ${want}`);
    if (state) ok(p.gui() === state || p.gui().endsWith(`/${state}`), `${what}, key ${i + 1} (${key}): ${p.gui()}, not ${state}`);
  }
}
const OPEN = ['ok', 'a286 s285', WIZARD], ROW = ['ok', ['a286 s285,290,290', 'a286 s290,290,285'], WIZARD], LEAVE = ['ok', 'a8 s', SINGLE], DOWN = ['down', 'a s'], UP = ['up', 'a s'];

export const playFuncs = () => session('the functions', {}, async (p, ok) => {
  const { press, taken, files, MODEL } = p;
  for (const k of ['chart', 'grey', 'chart']) p.shoot(k);
  taken();
  press('play');
  ok(taken() === 'a0,238,8 s' && p.gui() === SINGLE, `PLAY: ${p.gui()}`);
  const [one, two, three] = pictures(files());
  if (MODEL === 'E148') {
    // two stars up, one down; the file keeps its picture, its header changes
    const was = files().get(three).data;
    await walk(p, ok, 'Rating', [OPEN, DOWN, DOWN, ROW, ['up', 'a s551,550'], ['up', 'a s551,550'], ['down', 'a s551,550'], LEAVE]);
    const now = files();
    ok(!same(now.get(three).data, was) && pictures(now).length === 3, 'the rating is in the picture\'s file');
    return;
  }
  let was = files();
  await walk(p, ok, 'Share Order', [OPEN, DOWN, ROW, ['up', 'a s460,299,458'], LEAVE]);
  let now = files();
  ok(now.get('IMGSHARE/RESERVE')?.data.length === 8192 && [one, two, three].every((f) => same(was.get(f).data, now.get(f).data)), `Share Order: ${[...now.keys()]}`);
  const turned = [await orientation(now.get(three).data)];
  await walk(p, ok, 'Rotate', [OPEN, UP, UP, UP, ROW]);
  for (let k = 0; k < 4; k++) {
    press('up');
    const got = taken();
    ok(got === 'a s385,383', `Rotate, step ${k + 1}: requests ${got}`);
    turned.push(await orientation(files().get(three).data));
  }
  await walk(p, ok, 'Rotate', [LEAVE]);
  ok(turned.join() === '1,8,3,6,1', `Rotate: the Exif Orientation goes ${turned}`);
  await walk(p, ok, 'Print Order', [OPEN, ...times(5, DOWN), ['ok', 'a s245', 'ID_ST_EDIT_FROM_PLAY'], ['ok', 'a202 s199,204,200,339,339'], ['up', 'a s205,339,339'], ['ok', 'a s206'], ['ok', 'a s207'], ['ok', 'a209,8 s210', SINGLE]]);
  const order = files().get('MISC/AUTPRINT.MRK');
  ok(order && String.fromCharCode(...order.data).includes(three.split('/').at(-1)), 'Print Order: MISC/AUTPRINT.MRK names the picture');
  was = files();
  await walk(p, ok, 'Protect', [OPEN, DOWN, DOWN, ROW, ['up', 'a s299,299,298'], LEAVE]);
  now = files();
  ok(now.get(three).attr === 0x21 && now.get(two).attr === 0x20 && same(was.get(three).data, now.get(three).data), `Protect: attributes ${[one, two, three].map((f) => now.get(f).attr.toString(16))}`);
  press('delete', 600);
  ok(p.gui().endsWith('ID_ST_PROTECT_BLINK_SINGLE') && files().has(three), `Erase leaves the protected picture: ${p.gui()}`);
  ok(p.reach(SINGLE), `the note goes: ${p.gui()}`);
  taken();
  await walk(p, ok, 'INFO', [['info', 'a13 s334,7,7', 'ID_ST_DISP_DETAIL'], ['info', 'a13 s', 'ID_ST_DISP_OFF'], ['info', 'a s', SINGLE]]);
  const zoom = 'a297 s19,452,342,19', step = 'a16 s342,19';
  await walk(p, ok, 'the enlarged view', [['dial1', zoom, 'ID_ST_ZOOM_MODE2'], ['dial1', zoom], ...['up', 'down', 'left', 'right'].map((k) => [k, step]), ['dial-1', zoom], ['dial-1', 'a8 s', SINGLE]]);
  await walk(p, ok, 'the next picture', [['left', 'a9 s344,344,391', SINGLE], ['right', 'a9 s344,344,391', SINGLE]]);
  await walk(p, ok, 'the index view', [['dial-1', 'a26 s386,28,3,5,2,2', 'ID_ST_INDEX_DISPLAY'], ['dial-1', null, 'ID_ST_CALENDAR_DISPLAY'], ['left', 'a s320', 'ID_ST_CALENDAR_DISPLAY']]);
});

const protectBoth = async (p, ok) => {
  for (const k of ['chart', 'grey']) p.shoot(k);
  p.press('play');
  for (const i of [0, 1]) {
    if (i) p.press('left');
    p.press('ok');
    for (let k = 0; k < (PROTECT_ROW[p.MODEL] ?? 2); k++) p.press('down');
    for (const k of ['ok', 'up', 'ok']) p.press(k);
  }
  const m = p.files();
  ok(p.gui() === SINGLE && pictures(m).length === 2 && pictures(m).every((f) => m.get(f).attr === 0x21), `both pictures are protected: ${[...m].map(([k, f]) => `${k} ${f.attr.toString(16)}`)}, ${p.gui()}`);
  return m;
};
const playbackMenu = (p, row) => { for (const k of ['menu', 'left', ...times(3, 'down'), 'right', ...times(row, 'down')]) p.press(k, k === 'menu' ? 1500 : 800); };

// how: undefined, or 'no end' (the control: command 5 runs, and its end does not come)
export const resetProtect = (how) => session(`Reset Protect${how ? `, ${how}` : ''}`, {}, async (p, ok) => {
  const was = await protectBoth(p, ok), media = p.ca.media, names = pictures(was);
  if (how) media._end = () => {};
  playbackMenu(p, RESET_ROW[p.MODEL]);
  p.press('ok'); p.press('up');
  p.press('ok', 3000);
  const now = p.files();
  ok(media.started?.cmd === 5 && names.every((f) => now.get(f)?.attr === 0x20 && same(was.get(f).data, now.get(f).data)), `after Reset Protect: ${[...now].map(([k, f]) => `${k} ${f.attr.toString(16)}`)}, ${JSON.stringify(media.started)}`);
  if (how) {
    let stop = null;
    try { p.press('ok'); p.press('up'); p.press('ok', 3000); } catch (e) { stop = String(e?.message ?? e); }
    ok(media.unlocks === 0 && /S-MDAEND: a second media control start while/.test(stop ?? ''), `without its end the media control still runs at the next one: ${stop?.slice(0, 160)}`);
    return;
  }
  ok(media.unlocks === 1 && p.pl.stand_ins_in_use().includes('S-MDAEND') && p.gui() === 'SS_MENU/ID_ST_MENU', `S-MDAEND ended it: ${media.unlocks}, ${p.gui()}`);
  p.press('menu'); p.press('play');
  if (ERASE_BY_WIZARD.includes(p.MODEL)) for (const k of ['ok', 'up', 'ok', 'up', 'ok']) p.press(k);
  else for (const k of ['delete', 'up', 'ok']) p.press(k);
  ok(pictures(p.files()).length === 1, `Erase takes one: ${pictures(p.files())}, ${p.gui()}`);
});

// how: undefined, 'no-effectstart' or 'no-playbgm'
export const slideShow = (how) => session('the slideshow', { how }, async (p, ok) => {
  const { press, ca, lab } = p;
  for (const k of ['chart', 'grey']) p.shoot(k);
  press('play');
  playbackMenu(p, 0);
  press('ok');
  p.taken();
  let stop = null;
  try { press('ok', 300); } catch (e) { stop = String(e?.message ?? e); }
  if (how === 'no-playbgm') { ok(stop !== null && ca.play_native.bgm_reads === 0, `without S-PLAYBGM the start stops: ${stop?.slice(0, 80)}`); return; }
  if (stop !== null) throw new Error(stop);
  const seen = [], at = (state) => p.reach(state, 6000);
  const shown = () => {
    const e = lab.compose('tft', false, false), img = e.planes?.IMG1 ?? {};
    ok(e.status === 'NONE' && !e.errors.length && img.result === 'drawn', `${p.gui()}: the frame composes (${e.status}, ${JSON.stringify(e.errors.slice(0, 1))})`);
    return p.sha(p.rows(img.base, img.stride, 2 * img.w, img.h));
  };
  const opened = at(SHOW), first = p.taken();
  ok(opened && first === 'a220 s219,241', `the show opens: ${p.gui()}, ${first}`);
  p.idle(1000);
  seen.push(shown());
  if (how === 'no-effectstart') {
    ok(at(FADE), `the first fade: ${p.gui()}`);
    p.idle(10000);
    press('ok');
    ok(p.gui() === FADE, `without EFFECT's tasks the fade does not end, nor does OK end the show: ${p.gui()}`);
    return;
  }
  for (let k = 0; k < 2; k++) {
    ok(at(FADE) && at(SHOW), `fade ${k + 1} comes and ends: ${p.gui()}`);
    p.idle(500);
    seen.push(shown());
  }
  ok(seen[0] !== seen[1] && seen[2] === seen[0], `the pictures shown: ${seen}`);
  ok(ca.play_native.effect_sends >= 4 && ca.play_native.tids.some(([, n]) => n === 'EFFECT_EXE'), `EFFECT's requests: ${ca.play_native.effect_sends}`);
  const used = p.pl.stand_ins_in_use();
  ok(used.includes('H-EFFECTSTART') && used.includes('S-PLAYBGM') === (ca.play_native.bgm_reads > 0), `in use: ${used.filter((x) => /EFFECT|BGM/.test(x))}, ${ca.play_native.bgm_reads}`);
  press('ok');
  ok(p.reach(SINGLE), `OK ends the show: ${p.gui()}`);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const M = process.env.OM_EMU_MODEL, only = process.argv[2], all = [];
  if (!only || only === '--funcs') if (M === 'E144' || M === 'E148') all.push(playFuncs);
  if (!only || only === '--reset') if (RESET_ROW[M]) all.push(() => resetProtect(), () => resetProtect('no end'));
  if (!only || only === '--slide') if (SLIDE_BODIES.includes(M)) all.push(() => slideShow(), () => slideShow('no-effectstart'), ...(M === 'E130' || M === 'E125' ? [() => slideShow('no-playbgm')] : []));
  let n = 0;
  const bad = [];
  for (const f of all) { const r = await f(); n += r.checks; bad.push(...r.bad); }
  console.log(`${M}, playback's functions under camapp 3: ${n - bad.length}/${n}`);
  bad.forEach((x) => console.log(`  ${x}`));
  process.exit(bad.length || !n ? 1 : 0);
}
